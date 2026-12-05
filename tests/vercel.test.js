// Simula a função serverless da Vercel (api/index.js) com fotos guardadas no banco.
process.env.STORAGE_FOTOS = 'db';
process.env.CRON_SECRET = 'segredo-do-cron-123';
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const { Cliente } = require('./helper');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
let servidor; let base; let M; let admin;

before(async () => {
  const handler = require('../api/index.js');
  M = require('../backend/models');
  servidor = http.createServer(handler);
  await new Promise((r) => servidor.listen(0, r));
  base = `http://127.0.0.1:${servidor.address().port}`;
  admin = new Cliente(base);
  await admin.entrar('admin@teste.com', 'Senha-Forte-123'); // 1ª requisição prepara o banco
});
after(async () => { servidor.close(); await M.sequelize.close(); });

describe('função serverless', () => {
  test('rota de saúde e login respondem pela função', async () => {
    assert.equal((await new Cliente(base).get('/saude')).status, 200);
    const r = await admin.get('/');
    assert.equal(r.status, 200);
    assert.match(r.html, /Painel|Arena da Fé/);
  });

  test('cron de lembretes exige o segredo', async () => {
    assert.equal((await new Cliente(base).get('/cron/lembretes')).status, 401);
    const errado = await fetch(base + '/cron/lembretes', { headers: { authorization: 'Bearer outro' } });
    assert.equal(errado.status, 401);
    const ok = await fetch(base + '/cron/lembretes', { headers: { authorization: 'Bearer segredo-do-cron-123' } });
    assert.equal(ok.status, 200);
    assert.equal((await ok.json()).ok, true);
  });
});

describe('fotos guardadas no banco', () => {
  let nome;
  test('envio grava no banco e a foto é servida em /uploads', async () => {
    const time = await M.Time.findOne();
    await admin.get('/jogadores/novo');
    const form = new FormData();
    Object.entries({ nome: 'Jogador Com Foto', posicao: 'Meia', numero_camisa: '77', time_id: String(time.id), ativo: 'on' }).forEach(([k, v]) => form.append(k, v));
    form.append('foto', new Blob([PNG], { type: 'image/png' }), 'foto.png');
    const res = await fetch(`${base}/jogadores?_csrf=${admin.token}`, { method: 'POST', body: form, redirect: 'manual', headers: admin.cab() });
    assert.equal(res.status, 302, 'cadastro deve redirecionar');
    const j = await M.Jogador.findOne({ where: { numero_camisa: 77 } });
    nome = j.foto;
    assert.match(nome, /\.png$/);
    assert.equal(await M.Foto.count({ where: { nome } }), 1);
    const img = await fetch(`${base}/uploads/${nome}`);
    assert.equal(img.status, 200);
    assert.equal(img.headers.get('content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await img.arrayBuffer()), PNG);
  });

  test('foto inexistente não é servida e remover apaga do banco', async () => {
    assert.notEqual((await fetch(`${base}/uploads/nao-existe.png`, { redirect: 'manual' })).status, 200); // sem foto: não serve nada
    require('../backend/middleware/upload').removerFoto(nome);
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(await M.Foto.count({ where: { nome } }), 0);
    assert.notEqual((await fetch(`${base}/uploads/${nome}`, { redirect: 'manual' })).status, 200);
  });

  test('arquivo que não é imagem é recusado', async () => {
    const time = await M.Time.findOne();
    const form = new FormData();
    Object.entries({ nome: 'Sem Foto Valida', posicao: 'Meia', numero_camisa: '78', time_id: String(time.id) }).forEach(([k, v]) => form.append(k, v));
    form.append('foto', new Blob(['<script>alert(1)</script>'], { type: 'text/html' }), 'x.html');
    await fetch(`${base}/jogadores?_csrf=${admin.token}`, { method: 'POST', body: form, redirect: 'manual', headers: admin.cab() });
    const j = await M.Jogador.findOne({ where: { numero_camisa: 78 } });
    assert.ok(j && !j.foto);
    assert.equal(await M.Foto.count(), 0);
  });
});
