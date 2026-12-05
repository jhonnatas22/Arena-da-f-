const { DataTypes } = require('sequelize');
const { sequelize, Temporada, Time, Jogador, Partida, Presenca } = require('../models');

async function addIfMissing(tabela, coluna, definicao) {
  const qi = sequelize.getQueryInterface();
  const cols = await qi.describeTable(tabela);
  if (!cols[coluna]) {
    await qi.addColumn(tabela, coluna, definicao);
    console.log(`Migração: coluna ${tabela}.${coluna} criada.`);
  }
}

// Adiciona colunas novas em bancos já existentes (sync() não altera tabelas prontas)
module.exports = async function migrar() {
  await addIfMissing('usuarios', 'aprovado', { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true });
  await addIfMissing('times', 'temporada_id', { type: DataTypes.INTEGER, allowNull: true });
  await addIfMissing('partidas', 'temporada_id', { type: DataTypes.INTEGER, allowNull: true });
  await addIfMissing('presencas', 'time_id', { type: DataTypes.INTEGER, allowNull: true });
  await addIfMissing('times', 'capitao2_id', { type: DataTypes.INTEGER, allowNull: true });
  await addIfMissing('usuarios', 'deve_trocar_senha', { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false });
  await addIfMissing('usuarios', 'reset_solicitado_em', { type: DataTypes.DATE, allowNull: true });
  await addIfMissing('usuarios', 'reset_token_hash', { type: DataTypes.STRING(64), allowNull: true });
  await addIfMissing('usuarios', 'reset_expira', { type: DataTypes.DATE, allowNull: true });
  await addIfMissing('partidas', 'mvp_id', { type: DataTypes.INTEGER, allowNull: true });
  await addIfMissing('gols', 'contra', { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false });
  await addIfMissing('jogadores', 'valor_mercado', { type: DataTypes.DECIMAL(14, 2), allowNull: true });

  // "Time Verde" passa a ser "Time Vermelho" (mantém jogadores, partidas e histórico)
  const verde = await Time.findOne({ where: { nome: 'Time Verde' } });
  if (verde && !(await Time.findOne({ where: { nome: 'Time Vermelho' } }))) {
    verde.nome = 'Time Vermelho';
    if (verde.cor === '#16a34a') verde.cor = '#dc2626';
    if (verde.escudo === '🟢') verde.escudo = '🔴';
    await verde.save();
    console.log('Migração: Time Verde renomeado para Time Vermelho.');
  }

  // Temporadas: garante uma temporada ativa e liga dados antigos a ela
  if ((await Temporada.count()) === 0) {
    await Temporada.create({ nome: 'Temporada 1', total_partidas: 7, status: 'ativa' });
    console.log('Migração: Temporada 1 criada.');
  }
  const ativa = await Temporada.findOne({ where: { status: 'ativa' }, order: [['id', 'DESC']] });
  if (ativa) {
    await Time.update({ temporada_id: ativa.id }, { where: { temporada_id: null } });
    await Partida.update({ temporada_id: ativa.id }, { where: { temporada_id: null } });
  }

  // Presenças antigas: registra a equipe do jogador na época
  const semTime = await Presenca.findAll({ where: { time_id: null } });
  if (semTime.length) {
    const jogadores = await Jogador.findAll({ attributes: ['id', 'time_id'] });
    const mapa = new Map(jogadores.map((j) => [j.id, j.time_id]));
    for (const p of semTime) {
      const t = mapa.get(p.jogador_id);
      if (t) { p.time_id = t; await p.save(); }
    }
  }
};
