const { Op } = require('sequelize');
const { Temporada, Partida } = require('../models');

async function temporadaAtiva() {
  return Temporada.findOne({ where: { status: 'ativa' }, order: [['id', 'DESC']] });
}

// Contexto para telas com seletor de temporada (?temporada=ID ou ?temporada=todas)
async function contexto(req, permitirTodas = false) {
  const temporadas = await Temporada.findAll({ order: [['id', 'DESC']] });
  const ativa = temporadas.find((t) => t.status === 'ativa') || null;
  const q = req.query.temporada;
  let selecionada = null;
  let todas = false;
  if (permitirTodas && q === 'todas') todas = true;
  else selecionada = temporadas.find((t) => String(t.id) === String(q)) || ativa || temporadas[0] || null;
  return { temporadas, ativa, selecionada, todas, permitirTodas };
}

async function progresso(temporada) {
  if (!temporada) return null;
  const [finalizadas, agendadas] = await Promise.all([
    Partida.count({ where: { temporada_id: temporada.id, status: 'finalizada' } }),
    Partida.count({ where: { temporada_id: temporada.id, status: 'agendada' } })
  ]);
  const usadas = finalizadas + agendadas;
  return {
    total: temporada.total_partidas, finalizadas, agendadas, usadas,
    restantes: Math.max(0, temporada.total_partidas - usadas),
    completa: finalizadas >= temporada.total_partidas,
    lotada: usadas >= temporada.total_partidas
  };
}

module.exports = { temporadaAtiva, contexto, progresso };
