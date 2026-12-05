const { Op } = require('sequelize');
const { Temporada, Time, Jogador, Partida, Presenca } = require('../models');
const { contexto, temporadaAtiva } = require('../services/temporadas');
const { classificacao } = require('../services/stats');
const { texto } = require('../services/util');

const corValida = (c) => /^#[0-9a-fA-F]{6}$/.test(c || '');

// Elenco de uma equipe: na temporada ativa, quem está nela agora; em temporadas
// encerradas, também quem atuou por ela (histórico das presenças).
async function elencoDoTime(time, ativaId) {
  const atual = { time_id: time.id };
  if (ativaId && time.temporada_id === ativaId) {
    return Jogador.findAll({ where: atual, order: [['ativo', 'DESC'], ['nome', 'ASC']] });
  }
  const pres = await Presenca.findAll({ where: { time_id: time.id }, attributes: ['jogador_id'], raw: true });
  const ids = [...new Set(pres.map((p) => p.jogador_id))];
  const where = ids.length ? { [Op.or]: [atual, { id: { [Op.in]: ids } }] } : atual;
  return Jogador.findAll({ where, order: [['ativo', 'DESC'], ['nome', 'ASC']] });
}

exports.index = async (req, res) => {
  const ctx = await contexto(req);
  const sel = ctx.selecionada;
  const times = await Time.findAll({
    where: sel ? { temporada_id: sel.id } : {},
    include: [{ model: Jogador, as: 'capitao' }, { model: Jogador, as: 'capitao2' }],
    order: [['nome', 'ASC']]
  });
  const elencos = new Map();
  for (const t of times) elencos.set(t.id, await elencoDoTime(t, ctx.ativa && ctx.ativa.id));
  const tabela = await classificacao(sel ? sel.id : null);
  const statsPorTime = new Map(tabela.map((l) => [l.time.id, l]));
  res.render('times/index', { title: 'Equipes', pagina: 'times', times, elencos, statsPorTime, ...ctx });
};

exports.ver = async (req, res) => {
  const time = await Time.findByPk(req.params.id, { include: [{ model: Jogador, as: 'capitao' }, { model: Jogador, as: 'capitao2' }, { model: Temporada, as: 'temporada' }] });
  if (!time) return res.status(404).render('erro', { title: 'Não encontrado', codigo: 404, mensagem: 'Equipe não encontrada.' });
  const ativa = await temporadaAtiva();
  const editavel = Boolean(ativa && time.temporada_id === ativa.id);
  const jogadores = await elencoDoTime(time, ativa && ativa.id);
  const outros = await Time.findAll({ where: { id: { [Op.ne]: time.id }, temporada_id: time.temporada_id }, order: [['nome', 'ASC']] });
  const stats = (await classificacao(time.temporada_id)).find((l) => l.time.id === time.id);
  const candidatos = editavel
    ? await Jogador.findAll({ where: { ativo: true, [Op.or]: [{ time_id: { [Op.ne]: time.id } }, { time_id: null }] }, include: [{ model: Time, as: 'time' }], order: [['nome', 'ASC']] })
    : [];
  res.render('times/ver', { title: time.nome, pagina: 'times', time, jogadores, outros, stats, editavel, candidatos });
};

exports.adicionarElenco = async (req, res) => {
  const time = await Time.findByPk(req.params.id);
  if (!time) return res.redirect('/times');
  const ativa = await temporadaAtiva();
  if (!ativa || time.temporada_id !== ativa.id) {
    res.flash('erro', 'Só é possível montar elencos de equipes da temporada ativa.');
    return res.redirect('/times/' + time.id);
  }
  let ids = req.body.jogador_ids || [];
  if (!Array.isArray(ids)) ids = [ids];
  ids = ids.map(Number).filter(Boolean);
  if (!ids.length) {
    res.flash('erro', 'Marque pelo menos um jogador para adicionar.');
    return res.redirect('/times/' + time.id);
  }
  const jogadores = await Jogador.findAll({ where: { id: { [Op.in]: ids }, ativo: true } });
  let adicionados = 0;
  let semCamisa = 0;
  for (const j of jogadores) {
    if (j.time_id === time.id) continue;
    if (j.time_id) {
      await Time.update({ capitao_id: null }, { where: { id: j.time_id, capitao_id: j.id } });
      await Time.update({ capitao2_id: null }, { where: { id: j.time_id, capitao2_id: j.id } });
    }
    if (j.numero_camisa !== null && (await Jogador.findOne({ where: { time_id: time.id, numero_camisa: j.numero_camisa } }))) {
      j.numero_camisa = null;
      semCamisa++;
    }
    j.time_id = time.id;
    await j.save();
    adicionados++;
  }
  res.flash('ok', `${adicionados} jogador(es) adicionado(s) a ${time.nome}.` + (semCamisa ? ` ${semCamisa} ficaram sem número de camisa por conflito; defina o número em Jogadores.` : ''));
  res.redirect('/times/' + time.id);
};

exports.novo = (req, res) => {
  res.render('times/form', { title: 'Nova equipe', pagina: 'times', time: null, valores: { cor: '#dc2626', escudo: '⚽' }, erros: [], jogadores: [] });
};

function ler(body) {
  return { nome: texto(body.nome, 80), cor: texto(body.cor, 9), escudo: texto(body.escudo, 8) || '⚽', capitao_id: Number(body.capitao_id) || null, capitao2_id: Number(body.capitao2_id) || null };
}

exports.criar = async (req, res) => {
  const d = ler(req.body);
  const erros = [];
  if (d.nome.length < 3) erros.push('Informe o nome da equipe (mín. 3 caracteres).');
  if (!corValida(d.cor)) erros.push('Cor inválida.');
  if (await Time.findOne({ where: { nome: d.nome } })) erros.push('Já existe uma equipe com este nome.');
  const ativa = await temporadaAtiva();
  if (!ativa) erros.push('Não há temporada ativa. Crie uma temporada antes de adicionar equipes.');
  if (erros.length) return res.status(422).render('times/form', { title: 'Nova equipe', pagina: 'times', time: null, valores: d, erros, jogadores: [] });
  await Time.create({ nome: d.nome, cor: d.cor, escudo: d.escudo, temporada_id: ativa.id });
  res.flash('ok', 'Equipe criada.');
  res.redirect('/times');
};

exports.editar = async (req, res) => {
  const time = await Time.findByPk(req.params.id);
  if (!time) return res.redirect('/times');
  const jogadores = await Jogador.findAll({ where: { time_id: time.id, ativo: true }, order: [['nome', 'ASC']] });
  res.render('times/form', { title: 'Editar equipe', pagina: 'times', time, valores: time.get(), erros: [], jogadores });
};

exports.atualizar = async (req, res) => {
  const time = await Time.findByPk(req.params.id);
  if (!time) return res.redirect('/times');
  const d = ler(req.body);
  const erros = [];
  if (d.nome.length < 3) erros.push('Informe o nome da equipe (mín. 3 caracteres).');
  if (!corValida(d.cor)) erros.push('Cor inválida.');
  if (await Time.findOne({ where: { nome: d.nome, id: { [Op.ne]: time.id } } })) erros.push('Já existe outra equipe com este nome.');
  for (const cid of [d.capitao_id, d.capitao2_id]) {
    if (cid && !(await Jogador.findOne({ where: { id: cid, time_id: time.id } }))) { erros.push('Os capitães precisam pertencer à equipe.'); break; }
  }
  if (d.capitao_id && d.capitao_id === d.capitao2_id) erros.push('Escolha dois jogadores diferentes como capitães.');
  if (erros.length) {
    const jogadores = await Jogador.findAll({ where: { time_id: time.id, ativo: true }, order: [['nome', 'ASC']] });
    return res.status(422).render('times/form', { title: 'Editar equipe', pagina: 'times', time, valores: d, erros, jogadores });
  }
  await time.update({ nome: d.nome, cor: d.cor, escudo: d.escudo, capitao_id: d.capitao_id, capitao2_id: d.capitao2_id });
  res.flash('ok', 'Equipe atualizada.');
  res.redirect('/times/' + time.id);
};

exports.excluir = async (req, res) => {
  const time = await Time.findByPk(req.params.id);
  if (!time) return res.redirect('/times');
  const [jogadores, partidas] = await Promise.all([
    Jogador.count({ where: { time_id: time.id } }),
    Partida.count({ where: { [Op.or]: [{ time_casa_id: time.id }, { time_visitante_id: time.id }] } })
  ]);
  if (jogadores || partidas) {
    res.flash('erro', 'A equipe possui jogadores ou partidas vinculadas. Transfira os jogadores antes de excluir; equipes com partidas não podem ser removidas.');
    return res.redirect('/times/' + time.id);
  }
  await time.destroy();
  res.flash('ok', 'Equipe excluída.');
  res.redirect('/times');
};

exports.transferir = async (req, res) => {
  const jogador = await Jogador.findByPk(req.body.jogador_id);
  const destino = await Time.findByPk(req.body.time_id);
  if (!jogador || !destino) {
    res.flash('erro', 'Jogador ou equipe de destino inválidos.');
    return res.redirect('/times');
  }
  if (jogador.time_id === destino.id) {
    res.flash('erro', 'O jogador já pertence a esta equipe.');
    return res.redirect('/times/' + destino.id);
  }
  const origem = jogador.time_id;
  let aviso = '';
  if (jogador.numero_camisa !== null) {
    const conflito = await Jogador.findOne({ where: { time_id: destino.id, numero_camisa: jogador.numero_camisa } });
    if (conflito) { jogador.numero_camisa = null; aviso = ' A camisa estava em uso na nova equipe e foi removida — defina um novo número.'; }
  }
  if (origem) {
    await Time.update({ capitao_id: null }, { where: { id: origem, capitao_id: jogador.id } });
    await Time.update({ capitao2_id: null }, { where: { id: origem, capitao2_id: jogador.id } });
  }
  jogador.time_id = destino.id;
  await jogador.save();
  res.flash('ok', `${jogador.nome} foi transferido para ${destino.nome}.${aviso}`);
  res.redirect(origem ? '/times/' + origem : '/times');
};
