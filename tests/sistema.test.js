const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { subir } = require('./helper');

let ctx; let admin; let M; let stats;
const SENHA_ADMIN = 'Senha-Forte-123';

before(async () => {
  ctx = await subir();
  M = require('../backend/models');
  stats = require('../backend/services/stats');
  admin = ctx.novoCliente();
  await admin.entrar('admin@teste.com', SENHA_ADMIN);
});
after(async () => { ctx.servidor.close(); await M.sequelize.close(); });

describe('segurança', () => {
  test('POST sem token CSRF é bloqueado', async () => {
    const c = ctx.novoCliente();
    await c.get('/login');
    const r = await c.post('/login', { email: 'admin@teste.com', senha: SENHA_ADMIN }, { semToken: true });
    assert.equal(r.status, 403);
  });

  test('POST com token CSRF de outra sessão é bloqueado', async () => {
    const a = ctx.novoCliente(); const b = ctx.novoCliente();
    await a.get('/login'); await b.get('/login');
    b.token = a.token; // token que não pertence ao cookie de b
    const r = await b.post('/login', { email: 'admin@teste.com', senha: SENHA_ADMIN });
    assert.equal(r.status, 403);
  });

  test('todo formulário POST recebe o token automaticamente', async () => {
    const r = await admin.get('/usuarios');
    const forms = r.html.match(/<form\b[^>]*method="post"[^>]*>/gi) || [];
    assert.ok(forms.length >= 2);
    assert.equal((r.html.match(/name="_csrf"/g) || []).length, forms.length);
  });

  test('cabeçalhos de segurança presentes', async () => {
    const r = await admin.get('/');
    assert.match(r.res.headers.get('content-security-policy'), /default-src 'self'/);
    assert.equal(r.res.headers.get('x-frame-options'), 'SAMEORIGIN');
  });

  test('senha temporária força a troca e rejeita senha fraca', async () => {
    const u = await M.Usuario.create({ nome: 'Admin Dois', email: 'a2@teste.com', senha_hash: await require('bcryptjs').hash('Temporaria#9', 10), perfil: 'admin', deve_trocar_senha: true });
    const c = ctx.novoCliente();
    const login = await c.entrar('a2@teste.com', 'Temporaria#9');
    assert.equal(login.location, '/perfil');
    assert.equal((await c.get('/partidas')).location, '/perfil');
    await c.post('/perfil/senha', { senha_atual: 'Temporaria#9', nova_senha: 'admin123', confirmar: 'admin123' });
    assert.equal((await u.reload()).deve_trocar_senha, true);
    await c.post('/perfil/senha', { senha_atual: 'Temporaria#9', nova_senha: 'Nova-Senha-77', confirmar: 'Nova-Senha-77' });
    assert.equal((await u.reload()).deve_trocar_senha, false);
    assert.equal((await c.get('/partidas')).status, 200); // sessão continua válida
  });
});

describe('cadastro, aprovação e sino', () => {
  let jogadorCli; let usuario;
  test('novo cadastro aparece no sino do admin com contador', async () => {
    const c = ctx.novoCliente(); await c.get('/cadastro');
    await c.post('/cadastro', { nome: 'Carlos Silva', email: 'carlos@teste.com', senha: 'Carlos#2026', confirmar: 'Carlos#2026' });
    const n = await admin.json('/notificacoes');
    assert.equal(n.totalCadastros, 1);
    assert.equal(n.cadastros[0].email, 'carlos@teste.com');
    assert.ok(n.total >= 1);
    assert.match((await admin.get('/')).html, /class="sino-badge"[^>]*>\s*1\s*</);
  });

  test('aprovar notifica o jogador, que entra e vê o aviso', async () => {
    usuario = await M.Usuario.findOne({ where: { email: 'carlos@teste.com' } });
    await admin.post(`/usuarios/${usuario.id}/aprovar`, {});
    jogadorCli = ctx.novoCliente();
    assert.equal((await jogadorCli.entrar('carlos@teste.com', 'Carlos#2026')).location, '/');
    const n = await jogadorCli.json('/notificacoes');
    assert.equal(n.naoLidas, 1);
    assert.match(n.itens[0].titulo, /aprovada/);
    assert.equal(n.cadastros.length, 0); // jogador não vê cadastros
  });

  test('marcar como lida zera o contador', async () => {
    await jogadorCli.post('/notificacoes/lidas', {}, { json: true });
    assert.equal((await jogadorCli.json('/notificacoes')).naoLidas, 0);
  });

  test('jogador não acessa áreas de admin', async () => {
    assert.equal((await jogadorCli.get('/usuarios')).status, 403);
    assert.equal((await jogadorCli.get('/backup/baixar')).status, 403);
  });

  test('comunicado e nova partida notificam os usuários', async () => {
    await admin.post('/comunicados', { titulo: 'Racha confirmado', mensagem: 'Sábado às 16h', tipo: 'aviso' });
    const n = await jogadorCli.json('/notificacoes');
    assert.ok(n.itens.some((i) => i.titulo === 'Racha confirmado'));
  });
});

describe('recuperação de senha', () => {
  test('sem e-mail configurado: pedido vai ao admin, que gera o link de uso único', async () => {
    const c = ctx.novoCliente(); await c.get('/esqueci');
    const r = await c.post('/esqueci', { email: 'carlos@teste.com' });
    assert.equal(r.location, '/login');
    const n = await admin.json('/notificacoes');
    assert.ok(n.itens.some((i) => /redefinir a senha/.test(i.titulo)));

    const u = await M.Usuario.findOne({ where: { email: 'carlos@teste.com' } });
    const gerado = await admin.post(`/usuarios/${u.id}/link-senha`, {});
    const link = gerado.html.match(/\/redefinir\/([a-f0-9]{64})/);
    assert.ok(link, 'link exibido para o admin');

    const antigo = ctx.novoCliente(); await antigo.entrar('carlos@teste.com', 'Carlos#2026');
    assert.equal((await antigo.get('/partidas')).status, 200);

    const novo = ctx.novoCliente();
    assert.equal((await novo.get(`/redefinir/${link[1]}`)).status, 200);
    const fraca = await novo.post(`/redefinir/${link[1]}`, { senha: 'admin123', confirmar: 'admin123' });
    assert.equal(fraca.status, 422);
    const ok = await novo.post(`/redefinir/${link[1]}`, { senha: 'Outra-Senha-55', confirmar: 'Outra-Senha-55' });
    assert.equal(ok.location, '/login');
    assert.equal((await ctx.novoCliente().entrar('carlos@teste.com', 'Outra-Senha-55')).location, '/');
    assert.equal((await novo.get(`/redefinir/${link[1]}`)).status, 410); // uso único
    assert.equal((await antigo.get('/partidas')).location, '/login'); // sessão antiga caiu
  });

  test('e-mail inexistente recebe a mesma resposta (não revela contas)', async () => {
    const c = ctx.novoCliente(); await c.get('/esqueci');
    const r = await c.post('/esqueci', { email: 'ninguem@teste.com' });
    assert.equal(r.location, '/login');
  });

  test('com e-mail configurado: link é enviado por e-mail', async () => {
    const mailer = require('../backend/services/mailer');
    const enviados = [];
    mailer.definirTransporte({ sendMail: async (m) => enviados.push(m) });
    const c = ctx.novoCliente(); await c.get('/esqueci');
    await c.post('/esqueci', { email: 'carlos@teste.com' });
    assert.equal(enviados.length, 1);
    assert.match(enviados[0].text, /\/redefinir\/[a-f0-9]{64}/);
    mailer.definirTransporte(null);
  });

  test('link inválido responde 410', async () => {
    assert.equal((await ctx.novoCliente().get('/redefinir/' + 'a'.repeat(64))).status, 410);
  });
});

describe('súmula: gols, gol contra, cartões, melhor em campo', () => {
  let casa; let fora; let jc; let jf; let partida;
  before(async () => {
    const t = await M.Temporada.findOne({ where: { status: 'ativa' } });
    casa = await M.Time.create({ nome: 'Leões', cor: '#f59e0b', escudo: 'L', temporada_id: t.id });
    fora = await M.Time.create({ nome: 'Águias', cor: '#1d4ed8', escudo: 'A', temporada_id: t.id });
    jc = await M.Jogador.create({ nome: 'Zé Casa', numero_camisa: 9, time_id: casa.id, posicao: 'Atacante' });
    jf = await M.Jogador.create({ nome: 'Beto Fora', numero_camisa: 5, time_id: fora.id, posicao: 'Zagueiro' });
    const r = await admin.post('/partidas', { data: '2026-12-20', horario: '16:00', local: 'Campo da Fé', time_casa_id: casa.id, time_visitante_id: fora.id });
    partida = await M.Partida.findOne({ order: [['id', 'DESC']] });
    assert.match(r.location, /\/partidas\/\d+/);
  });

  test('nova partida notifica outros usuários', async () => {
    const carlos = ctx.novoCliente(); await carlos.entrar('carlos@teste.com', 'Outra-Senha-55');
    const n = await carlos.json('/notificacoes');
    assert.ok(n.itens.some((i) => i.titulo === 'Nova partida agendada'));
  });

  test('gol normal e gol contra alimentam o placar corretamente', async () => {
    await admin.post(`/partidas/${partida.id}/gols`, { jogador_id: jc.id, quantidade: '1', minuto: '10' });
    await admin.post(`/partidas/${partida.id}/gols`, { jogador_id: jf.id, contra: '1', quantidade: '1', minuto: '30' }); // Beto faz contra: ponto do Leões
    await partida.reload();
    assert.equal(partida.gols_casa, 2);
    assert.equal(partida.gols_visitante, 0);
    const lista = await stats.estatisticasJogadores();
    const zeCasa = lista.find((l) => l.jogador.id === jc.id); const beto = lista.find((l) => l.jogador.id === jf.id);
    assert.equal(zeCasa.gols, 1);
    assert.equal(beto.gols, 0);
    assert.equal(beto.golsContra, 1);
  });

  test('remover gol contra desfaz o placar do time beneficiado', async () => {
    const gc = await M.Gol.findOne({ where: { partida_id: partida.id, contra: true } });
    await admin.post(`/partidas/${partida.id}/gols/${gc.id}/excluir`, {});
    await partida.reload();
    assert.equal(partida.gols_casa, 1);
    await admin.post(`/partidas/${partida.id}/gols`, { jogador_id: jf.id, contra: '1', quantidade: '1' });
    await partida.reload();
    assert.equal(partida.gols_casa, 2);
  });

  test('cartões e melhor em campo entram nas estatísticas (só partida finalizada para MVP)', async () => {
    await admin.post(`/partidas/${partida.id}/cartoes`, { jogador_id: jf.id, tipo: 'amarelo', minuto: '40' });
    await admin.post(`/partidas/${partida.id}/cartoes`, { jogador_id: jf.id, tipo: 'vermelho' });
    await admin.post(`/partidas/${partida.id}/mvp`, { jogador_id: jc.id });
    await admin.post(`/partidas/${partida.id}/resultado`, { gols_casa: '2', gols_visitante: '0', finalizar: '1' });
    const lista = await stats.estatisticasJogadores();
    const beto = lista.find((l) => l.jogador.id === jf.id); const ze = lista.find((l) => l.jogador.id === jc.id);
    assert.equal(beto.amarelos, 1);
    assert.equal(beto.vermelhos, 1);
    assert.equal(ze.mvps, 1);
    const pagina = await admin.get(`/partidas/${partida.id}`);
    assert.match(pagina.html, /gol contra/);
    assert.match(pagina.html, /Melhor em campo/);
    assert.equal((await admin.get('/artilharia')).status, 200);
    assert.equal((await admin.get(`/jogadores/${jf.id}`)).status, 200);
  });

  test('jogador com cartão não pode ser excluído', async () => {
    await admin.post(`/jogadores/${jf.id}/excluir`, {});
    assert.ok(await M.Jogador.findByPk(jf.id));
  });

  test('imagens de resultado e escalação são SVG válidos', async () => {
    for (const tipo of ['resultado', 'escalacao']) {
      const r = await admin.get(`/partidas/${partida.id}/imagem.svg?tipo=${tipo}`);
      assert.equal(r.status, 200);
      assert.match(r.res.headers.get('content-type'), /image\/svg\+xml/);
      assert.match(r.html, /^<svg[\s\S]*<\/svg>$/);
      assert.match(r.html, /Leões|LEÕES/i);
    }
  });

  test('imagem escapa nomes com caracteres especiais', async () => {
    await jc.update({ nome: 'Ze <script>&"' });
    const r = await admin.get(`/partidas/${partida.id}/imagem.svg?tipo=resultado`);
    assert.ok(!r.html.includes('<script>'));
    assert.match(r.html, /&lt;script&gt;/);
  });

  test('lembrete de presença avisa só quem não respondeu, uma vez', async () => {
    const { lembretesDePresenca } = require('../backend/services/notificacoes');
    const { hoje } = require('../backend/services/util');
    const u = await M.Usuario.findOne({ where: { email: 'carlos@teste.com' } });
    await jf.update({ usuario_id: u.id });
    await M.Partida.update({ status: 'agendada', data: hoje() }, { where: { id: partida.id } });
    assert.equal(await lembretesDePresenca(), 1);
    assert.equal(await lembretesDePresenca(), 0);
  });
});

describe('backup', () => {
  test('cria cópia consistente e lista', async () => {
    const backup = require('../backend/services/backup');
    const b = await backup.criar();
    assert.ok(fs.existsSync(b.caminho) && fs.statSync(b.caminho).size > 1000);
    assert.ok(backup.listar().length >= 1);
    const r = await admin.get('/backup/baixar');
    assert.equal(r.status, 200);
    assert.match(await admin.get('/usuarios').then((x) => x.html), /Backup do banco de dados/);
  });
});
