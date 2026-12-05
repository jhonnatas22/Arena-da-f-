const { Op } = require('sequelize');
const { Usuario, Jogador, Notificacao, Partida, Presenca, Time } = require('../models');
const { hoje } = require('./util');

const ativos = { ativo: true, aprovado: true };

// Cria uma notificação para cada usuário informado (ignora repetidas com a mesma `chave`)
async function notificar(usuarioIds, { tipo = 'aviso', titulo, mensagem = null, link = null, chave = null }) {
  const ids = [...new Set(usuarioIds.filter(Boolean))];
  if (!ids.length) return 0;
  let criadas = 0;
  if (chave) {
    const ja = await Notificacao.findAll({ where: { usuario_id: { [Op.in]: ids }, chave }, attributes: ['usuario_id'], raw: true });
    const set = new Set(ja.map((n) => n.usuario_id));
    ids.splice(0, ids.length, ...ids.filter((id) => !set.has(id)));
  }
  if (!ids.length) return 0;
  await Notificacao.bulkCreate(ids.map((usuario_id) => ({ usuario_id, tipo, titulo: titulo.slice(0, 160), mensagem: mensagem ? String(mensagem).slice(0, 255) : null, link, chave })));
  criadas = ids.length;
  return criadas;
}

async function idsTodos(exceto) {
  const us = await Usuario.findAll({ where: ativos, attributes: ['id'], raw: true });
  return us.map((u) => u.id).filter((id) => id !== exceto);
}
async function idsAdmins() {
  const us = await Usuario.findAll({ where: { ...ativos, perfil: 'admin' }, attributes: ['id'], raw: true });
  return us.map((u) => u.id);
}

const para = {
  todos: async (dados, exceto) => notificar(await idsTodos(exceto), dados),
  admins: async (dados) => notificar(await idsAdmins(), dados),
  usuario: async (id, dados) => notificar([id], dados)
};

// Lembrete de presença: partidas de hoje/amanhã, só para quem ainda não respondeu
async function lembretesDePresenca() {
  const d0 = hoje();
  const d1 = new Date(d0 + 'T12:00:00Z'); d1.setUTCDate(d1.getUTCDate() + 1);
  const amanha = d1.toISOString().slice(0, 10);
  const partidas = await Partida.findAll({ where: { status: 'agendada', data: { [Op.in]: [d0, amanha] } }, include: [{ model: Time, as: 'casa' }, { model: Time, as: 'visitante' }] });
  let total = 0;
  for (const p of partidas) {
    const jogadores = await Jogador.findAll({ where: { ativo: true, time_id: { [Op.in]: [p.time_casa_id, p.time_visitante_id] }, usuario_id: { [Op.ne]: null } } });
    const respondidas = await Presenca.findAll({ where: { partida_id: p.id, status: { [Op.ne]: 'pendente' } }, attributes: ['jogador_id'], raw: true });
    const resp = new Set(respondidas.map((r) => r.jogador_id));
    const alvo = jogadores.filter((j) => !resp.has(j.id)).map((j) => j.usuario_id);
    const quando = p.data === d0 ? 'hoje' : 'amanhã';
    total += await notificar(alvo, {
      tipo: 'lembrete', titulo: `Confirme sua presença: jogo ${quando}`,
      mensagem: `${p.casa.nome} x ${p.visitante.nome} às ${p.horario} · ${p.local}`, link: `/partidas/${p.id}`, chave: `lembrete-${p.id}`
    });
  }
  return total;
}

function agendarLembretes() {
  const rodar = () => lembretesDePresenca().catch((e) => console.error('Falha nos lembretes:', e.message));
  setTimeout(rodar, 5000).unref();
  const t = setInterval(rodar, 60 * 60 * 1000);
  t.unref();
  return t;
}

module.exports = { notificar, para, idsTodos, idsAdmins, lembretesDePresenca, agendarLembretes };
