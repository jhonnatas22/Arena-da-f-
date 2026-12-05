const { Op } = require('sequelize');
const { sequelize, Temporada, Time } = require('../models');
const { texto, inteiro, hoje } = require('../services/util');
const { progresso, temporadaAtiva } = require('../services/temporadas');
const { classificacao } = require('../services/stats');

const corValida = (c) => /^#[0-9a-fA-F]{6}$/.test(c || '');

exports.index = async (req, res) => {
  const temporadas = await Temporada.findAll({ order: [['id', 'DESC']] });
  const linhas = [];
  for (const t of temporadas) {
    const prog = await progresso(t);
    const tabela = await classificacao(t.id);
    const lider = prog.finalizadas > 0 && tabela.length ? tabela[0] : null;
    linhas.push({ t, prog, lider, qtdTimes: tabela.length });
  }
  res.render('temporadas/index', { title: 'Temporadas', pagina: 'temporadas', linhas });
};

async function dadosForm(valores = {}, erros = []) {
  const n = (await Temporada.count()) + 1;
  return {
    title: 'Nova temporada', pagina: 'temporadas', erros, ativa: await temporadaAtiva(),
    valores: { nome: `Temporada ${n}`, total_partidas: 7, cor1: '#dc2626', cor2: '#1d4ed8', escudo1: '🔴', escudo2: '🔵', ...valores }
  };
}

exports.nova = async (req, res) => {
  res.render('temporadas/form', await dadosForm());
};

exports.criar = async (req, res) => {
  const d = {
    nome: texto(req.body.nome, 80), total_partidas: inteiro(req.body.total_partidas),
    time1: texto(req.body.time1, 80), cor1: texto(req.body.cor1, 9), escudo1: texto(req.body.escudo1, 8) || '⚽',
    time2: texto(req.body.time2, 80), cor2: texto(req.body.cor2, 9), escudo2: texto(req.body.escudo2, 8) || '⚽'
  };
  const erros = [];
  if (d.nome.length < 3) erros.push('Informe o nome da temporada.');
  else if (await Temporada.findOne({ where: { nome: d.nome } })) erros.push('Já existe uma temporada com este nome.');
  if (!d.total_partidas || Number.isNaN(d.total_partidas) || d.total_partidas < 1 || d.total_partidas > 100) erros.push('O número de partidas deve ficar entre 1 e 100.');
  if (d.time1.length < 3 || d.time2.length < 3) erros.push('Informe o nome das duas novas equipes.');
  else if (d.time1.toLowerCase() === d.time2.toLowerCase()) erros.push('As duas equipes precisam ter nomes diferentes.');
  else {
    const usados = await Time.findAll({ where: { nome: { [Op.in]: [d.time1, d.time2] } } });
    if (usados.length) erros.push(`Já existe equipe com o nome “${usados[0].nome}” (de uma temporada anterior). Escolha nomes novos para as equipes.`);
  }
  if (!corValida(d.cor1) || !corValida(d.cor2)) erros.push('Cor inválida.');
  if (erros.length) return res.status(422).render('temporadas/form', await dadosForm(d, erros));

  let nova;
  await sequelize.transaction(async (t) => {
    await Temporada.update({ status: 'encerrada', data_encerramento: hoje() }, { where: { status: 'ativa' }, transaction: t });
    nova = await Temporada.create({ nome: d.nome, total_partidas: d.total_partidas, status: 'ativa' }, { transaction: t });
    await Time.create({ nome: d.time1, cor: d.cor1, escudo: d.escudo1, temporada_id: nova.id }, { transaction: t });
    await Time.create({ nome: d.time2, cor: d.cor2, escudo: d.escudo2, temporada_id: nova.id }, { transaction: t });
  });
  res.flash('ok', `${nova.nome} criada. Agora monte os elencos: abra cada equipe e use “Adicionar jogadores ao elenco”.`);
  res.redirect('/times');
};

exports.encerrar = async (req, res) => {
  const t = await Temporada.findByPk(req.params.id);
  if (!t || t.status !== 'ativa') return res.redirect('/temporadas');
  t.status = 'encerrada';
  t.data_encerramento = hoje();
  await t.save();
  res.flash('ok', `${t.nome} encerrada. Crie a próxima temporada quando for começar.`);
  res.redirect('/temporadas');
};
