const { Op } = require('sequelize');
const { sequelize, Temporada, Time, Jogador, Partida, Presenca, Gol, Assistencia, Cartao } = require('../models');
const { texto, inteiro, dataValida, hoje } = require('../services/util');
const { contexto, temporadaAtiva, progresso } = require('../services/temporadas');
const notif = require('../services/notificacoes');
const cartaoImagem = require('../services/cartaoImagem');

const incluirTimes = [{ model: Time, as: 'casa' }, { model: Time, as: 'visitante' }];

exports.index = async (req, res) => {
  const ctx = await contexto(req, true);
  const where = ctx.todas || !ctx.selecionada ? {} : { temporada_id: ctx.selecionada.id };
  const partidas = await Partida.findAll({ where, include: [...incluirTimes, { model: Temporada, as: 'temporada' }], order: [['data', 'DESC'], ['horario', 'DESC']] });
  const h = hoje();
  const proximas = partidas.filter((p) => p.status === 'agendada' && String(p.data) >= h).reverse();
  const historico = partidas.filter((p) => !proximas.includes(p));
  const prog = ctx.todas ? null : await progresso(ctx.selecionada);
  res.render('partidas/index', { title: 'Partidas', pagina: 'partidas', proximas, historico, prog, ...ctx });
};

// Notifica todos sobre uma partida (nova, alterada ou finalizada)
async function avisarPartida(partida, titulo, exceto, detalhe) {
  const p = await Partida.findByPk(partida.id, { include: incluirTimes });
  const quando = `${String(p.data).slice(8, 10)}/${String(p.data).slice(5, 7)} às ${p.horario}`;
  await notif.para.todos({
    tipo: 'partida', titulo, mensagem: detalhe || `${p.casa.nome} x ${p.visitante.nome} · ${quando} · ${p.local}`,
    link: '/partidas/' + p.id
  }, exceto);
}

async function timesDaTemporada(temporadaId) {
  return Time.findAll({ where: { temporada_id: temporadaId }, order: [['nome', 'ASC']] });
}

function sugerirData() {
  // próxima data com 7 dias a partir de hoje (partida semanal)
  const d = new Date(hoje() + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + 7);
  return d.toISOString().slice(0, 10);
}

exports.novo = async (req, res) => {
  const ativa = await temporadaAtiva();
  if (!ativa) {
    res.flash('erro', 'Não há temporada ativa. Crie uma nova temporada antes de agendar partidas.');
    return res.redirect('/temporadas');
  }
  const prog = await progresso(ativa);
  if (prog.lotada) {
    res.flash('erro', `A ${ativa.nome} já tem as ${ativa.total_partidas} partidas previstas. Encerre-a e crie a próxima temporada.`);
    return res.redirect('/temporadas');
  }
  const times = await timesDaTemporada(ativa.id);
  res.render('partidas/form', {
    title: 'Agendar partida', pagina: 'partidas', partida: null, erros: [], times, temporada: ativa, prog,
    valores: { data: sugerirData(), horario: '16:00', local: '', time_casa_id: times[0] && times[0].id, time_visitante_id: times[1] && times[1].id }
  });
};

async function validar(body, temporadaId) {
  const d = {
    data: texto(body.data, 10), horario: texto(body.horario, 5), local: texto(body.local, 160),
    time_casa_id: inteiro(body.time_casa_id), time_visitante_id: inteiro(body.time_visitante_id), observacoes: texto(body.observacoes, 255) || null
  };
  const erros = [];
  if (!dataValida(d.data)) erros.push('Informe uma data válida.');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(d.horario)) erros.push('Informe um horário válido (HH:MM).');
  if (d.local.length < 3) erros.push('Informe o local da partida.');
  if (!d.time_casa_id || !d.time_visitante_id) erros.push('Selecione as duas equipes.');
  else if (d.time_casa_id === d.time_visitante_id) erros.push('As equipes devem ser diferentes.');
  else {
    const n = await Time.count({ where: { id: { [Op.in]: [d.time_casa_id, d.time_visitante_id] }, temporada_id: temporadaId } });
    if (n !== 2) erros.push('As equipes precisam ser da mesma temporada da partida.');
  }
  return { d, erros };
}

exports.criar = async (req, res) => {
  const ativa = await temporadaAtiva();
  if (!ativa) {
    res.flash('erro', 'Não há temporada ativa. Crie uma nova temporada antes de agendar partidas.');
    return res.redirect('/temporadas');
  }
  const prog = await progresso(ativa);
  const { d, erros } = await validar(req.body, ativa.id);
  if (prog.lotada) erros.push(`A ${ativa.nome} já tem as ${ativa.total_partidas} partidas previstas.`);
  if (erros.length) return res.status(422).render('partidas/form', { title: 'Agendar partida', pagina: 'partidas', partida: null, valores: d, erros, times: await timesDaTemporada(ativa.id), temporada: ativa, prog });
  const p = await Partida.create({ ...d, temporada_id: ativa.id });
  await avisarPartida(p, 'Nova partida agendada', req.usuario.id);
  res.flash('ok', `Partida agendada (${prog.usadas + 1} de ${ativa.total_partidas} da ${ativa.nome}).`);
  res.redirect('/partidas/' + p.id);
};

exports.editar = async (req, res) => {
  const partida = await Partida.findByPk(req.params.id, { include: [{ model: Temporada, as: 'temporada' }] });
  if (!partida) return res.redirect('/partidas');
  res.render('partidas/form', { title: 'Editar partida', pagina: 'partidas', partida, valores: partida.get(), erros: [], times: await timesDaTemporada(partida.temporada_id), temporada: partida.temporada, prog: null });
};

exports.atualizar = async (req, res) => {
  const partida = await Partida.findByPk(req.params.id, { include: [{ model: Temporada, as: 'temporada' }] });
  if (!partida) return res.redirect('/partidas');
  const { d, erros } = await validar(req.body, partida.temporada_id);
  const trocouTimes = d.time_casa_id !== partida.time_casa_id || d.time_visitante_id !== partida.time_visitante_id;
  if (!erros.length && trocouTimes && (await Gol.count({ where: { partida_id: partida.id } }))) {
    erros.push('Não é possível trocar as equipes de uma partida que já tem gols registrados. Remova os gols primeiro.');
  }
  if (erros.length) return res.status(422).render('partidas/form', { title: 'Editar partida', pagina: 'partidas', partida, valores: d, erros, times: await timesDaTemporada(partida.temporada_id), temporada: partida.temporada, prog: null });
  const mudouAgenda = partida.status === 'agendada' && (String(partida.data) !== d.data || partida.horario !== d.horario || partida.local !== d.local);
  await partida.update(d);
  if (mudouAgenda) await avisarPartida(partida, 'Partida alterada: confira data, horário e local', req.usuario.id);
  res.flash('ok', 'Partida atualizada.');
  res.redirect('/partidas/' + partida.id);
};

exports.excluir = async (req, res) => {
  const partida = await Partida.findByPk(req.params.id);
  if (!partida) return res.redirect('/partidas');
  await sequelize.transaction(async (t) => {
    await Assistencia.destroy({ where: { partida_id: partida.id }, transaction: t });
    await Gol.destroy({ where: { partida_id: partida.id }, transaction: t });
    await Cartao.destroy({ where: { partida_id: partida.id }, transaction: t });
    await Presenca.destroy({ where: { partida_id: partida.id }, transaction: t });
    await partida.destroy({ transaction: t });
  });
  res.flash('ok', 'Partida excluída.');
  res.redirect('/partidas');
};

// Monta os elencos de uma partida: jogadores ativos das duas equipes agora +
// quem tem presença registrada por uma das equipes (mantém o histórico de temporadas passadas).
async function montarElencos(partida) {
  const ids = [partida.time_casa_id, partida.time_visitante_id];
  const atuais = await Jogador.findAll({ where: { ativo: true, time_id: { [Op.in]: ids } }, order: [['nome', 'ASC']] });
  const presencas = await Presenca.findAll({ where: { partida_id: partida.id } });
  const itens = new Map();
  atuais.forEach((j) => itens.set(j.id, { id: j.id, nome: j.nome, numero_camisa: j.numero_camisa, time_id: j.time_id }));
  const faltantes = presencas.filter((p) => !itens.has(p.jogador_id) && ids.includes(p.time_id));
  if (faltantes.length) {
    const extras = await Jogador.findAll({ where: { id: { [Op.in]: faltantes.map((p) => p.jogador_id) } } });
    extras.forEach((j) => {
      const pr = faltantes.find((p) => p.jogador_id === j.id);
      itens.set(j.id, { id: j.id, nome: j.nome, numero_camisa: j.numero_camisa, time_id: pr.time_id });
    });
  }
  const lista = [...itens.values()].sort((a, b) => a.nome.localeCompare(b.nome));
  return { itens, lista, presencas };
}

exports.ver = async (req, res) => {
  const partida = await Partida.findByPk(req.params.id, { include: [...incluirTimes, { model: Temporada, as: 'temporada' }] });
  if (!partida) return res.status(404).render('erro', { title: 'Não encontrada', codigo: 404, mensagem: 'Partida não encontrada.' });

  const { lista, presencas } = await montarElencos(partida);
  const statusPorJogador = new Map(presencas.map((p) => [p.jogador_id, p.status]));
  const status = (j) => statusPorJogador.get(j.id) || 'pendente';

  const elencos = {
    casa: lista.filter((j) => j.time_id === partida.time_casa_id),
    visitante: lista.filter((j) => j.time_id === partida.time_visitante_id)
  };
  const resumo = { confirmado: 0, recusado: 0, pendente: 0 };
  lista.forEach((j) => { resumo[status(j)]++; });

  const gols = await Gol.findAll({
    where: { partida_id: partida.id },
    include: [{ model: Jogador, as: 'autor' }, { model: Time, as: 'time' }, { model: Assistencia, as: 'assistencia', include: [{ model: Jogador, as: 'autor' }] }],
    order: [['minuto', 'ASC'], ['id', 'ASC']]
  });

  const cartoes = await Cartao.findAll({
    where: { partida_id: partida.id },
    include: [{ model: Jogador, as: 'autor' }, { model: Time, as: 'time' }],
    order: [['minuto', 'ASC'], ['id', 'ASC']]
  });
  const mvp = partida.mvp_id ? await Jogador.findByPk(partida.mvp_id) : null;

  const meu = req.usuario.jogador;
  const meuStatus = meu && lista.some((j) => j.id === meu.id) ? (statusPorJogador.get(meu.id) || 'pendente') : null;
  const prog = await progresso(partida.temporada);

  res.render('partidas/ver', { title: `${partida.casa.nome} x ${partida.visitante.nome}`, pagina: 'partidas', partida, elencos, status, resumo, gols, cartoes, mvp, meuStatus, prog });
};

async function definirPresenca(partida_id, jogador_id, status, time_id) {
  const existente = await Presenca.findOne({ where: { partida_id, jogador_id } });
  if (existente) {
    existente.status = status;
    if (time_id) existente.time_id = time_id;
    await existente.save();
  } else {
    await Presenca.create({ partida_id, jogador_id, status, time_id: time_id || null });
  }
}

exports.minhaPresenca = async (req, res) => {
  const partida = await Partida.findByPk(req.params.id);
  const meu = req.usuario.jogador;
  const status = req.body.status;
  if (!partida || !meu || !['confirmado', 'recusado'].includes(status)) {
    res.flash('erro', 'Não foi possível registrar sua resposta.');
    return res.redirect('/partidas');
  }
  if (![partida.time_casa_id, partida.time_visitante_id].includes(meu.time_id)) {
    res.flash('erro', 'Seu time não participa desta partida.');
    return res.redirect('/partidas/' + partida.id);
  }
  if (partida.status !== 'agendada') {
    res.flash('erro', 'Esta partida não aceita mais respostas de presença.');
    return res.redirect('/partidas/' + partida.id);
  }
  await definirPresenca(partida.id, meu.id, status, meu.time_id);
  res.flash('ok', status === 'confirmado' ? 'Presença confirmada. Bom jogo!' : 'Ausência registrada.');
  res.redirect(req.body.voltar === 'dashboard' ? '/' : '/partidas/' + partida.id);
};

exports.presencaAdmin = async (req, res) => {
  const partida = await Partida.findByPk(req.params.id);
  const jogador = await Jogador.findByPk(req.body.jogador_id);
  if (!partida || !jogador || !['pendente', 'confirmado', 'recusado'].includes(req.body.status)) {
    res.flash('erro', 'Dados inválidos.');
    return res.redirect('/partidas');
  }
  const { itens } = await montarElencos(partida);
  const item = itens.get(jogador.id);
  if (!item) {
    res.flash('erro', 'Este jogador não pertence às equipes da partida.');
    return res.redirect('/partidas/' + partida.id);
  }
  await definirPresenca(partida.id, jogador.id, req.body.status, item.time_id);
  res.redirect('/partidas/' + partida.id);
};

exports.resultado = async (req, res) => {
  const partida = await Partida.findByPk(req.params.id);
  if (!partida) return res.redirect('/partidas');
  const casa = inteiro(req.body.gols_casa);
  const vis = inteiro(req.body.gols_visitante);
  const status = req.body.finalizar ? 'finalizada' : req.body.status;
  if (!['agendada', 'finalizada', 'cancelada'].includes(status) || casa === null || vis === null || Number.isNaN(casa) || Number.isNaN(vis) || casa < 0 || vis < 0 || casa > 99 || vis > 99) {
    res.flash('erro', 'Informe um placar válido (números inteiros de 0 a 99) e a situação da partida.');
    return res.redirect('/partidas/' + partida.id);
  }
  const jaFinalizada = partida.status === 'finalizada';
  await partida.update({ gols_casa: casa, gols_visitante: vis, status });
  if (status === 'finalizada' && !jaFinalizada) {
    const pf = await Partida.findByPk(partida.id, { include: incluirTimes });
    await avisarPartida(pf, 'Fim de jogo', req.usuario.id, `${pf.casa.nome} ${casa} x ${vis} ${pf.visitante.nome}`);
  }
  let msg = status === 'finalizada'
    ? 'Resultado salvo e partida finalizada: a classificação foi atualizada.'
    : 'Resultado salvo. Atenção: a classificação só conta partidas com situação "Finalizada".';
  const temporada = await Temporada.findByPk(partida.temporada_id);
  if (status === 'finalizada' && temporada && temporada.status === 'ativa') {
    const prog = await progresso(temporada);
    if (prog.completa) msg += ` Todas as ${temporada.total_partidas} partidas da ${temporada.nome} foram finalizadas! Encerre a temporada e crie a próxima em “Temporadas”.`;
    else msg += ` (${prog.finalizadas} de ${temporada.total_partidas} partidas da temporada)`;
  }
  res.flash('ok', msg);
  res.redirect('/partidas/' + partida.id);
};

exports.adicionarGol = async (req, res) => {
  const partida = await Partida.findByPk(req.params.id);
  if (!partida) return res.redirect('/partidas');
  const volta = '/partidas/' + partida.id;
  const { itens } = await montarElencos(partida);
  const autor = itens.get(Number(req.body.jogador_id));
  const contra = req.body.contra === '1';
  const assistente = !contra && req.body.assistente_id ? itens.get(Number(req.body.assistente_id)) : null;
  const minuto = inteiro(req.body.minuto);
  const qtd = req.body.quantidade === undefined || req.body.quantidade === '' ? 1 : inteiro(req.body.quantidade);
  if (!autor) { res.flash('erro', 'Selecione um autor do gol que pertença a uma das equipes da partida.'); return res.redirect(volta); }
  if (req.body.assistente_id && (!assistente || assistente.time_id !== autor.time_id || assistente.id === autor.id)) {
    res.flash('erro', 'O assistente deve ser outro jogador da mesma equipe do autor.'); return res.redirect(volta);
  }
  if (qtd === null || Number.isNaN(qtd) || qtd < 1 || qtd > 30) { res.flash('erro', 'A quantidade de gols deve ser um número inteiro de 1 a 30.'); return res.redirect(volta); }
  if (Number.isNaN(minuto) || (minuto !== null && (minuto < 0 || minuto > 200))) { res.flash('erro', 'Minuto inválido.'); return res.redirect(volta); }

  // Gol contra: o gol é creditado à equipe adversária de quem o fez
  const beneficiado = contra ? (autor.time_id === partida.time_casa_id ? partida.time_visitante_id : partida.time_casa_id) : autor.time_id;
  await sequelize.transaction(async (t) => {
    for (let i = 0; i < qtd; i++) {
      const gol = await Gol.create({ partida_id: partida.id, jogador_id: autor.id, time_id: beneficiado, contra, minuto: qtd === 1 ? minuto : null }, { transaction: t });
      if (assistente) await Assistencia.create({ partida_id: partida.id, jogador_id: assistente.id, gol_id: gol.id }, { transaction: t });
    }
    if (beneficiado === partida.time_casa_id) partida.gols_casa += qtd; else partida.gols_visitante += qtd;
    await partida.save({ transaction: t });
  });
  res.flash('ok', (contra ? `Gol contra de ${autor.nome} registrado; o placar foi atualizado.` : qtd === 1 ? 'Gol registrado e placar atualizado.' : `${qtd} gols registrados para ${autor.nome} e placar atualizado.`) + (partida.status !== 'finalizada' ? ' Lembre-se de finalizar a partida para atualizar a classificação.' : ''));
  res.redirect(volta);
};

exports.removerGol = async (req, res) => {
  const gol = await Gol.findByPk(req.params.golId);
  if (!gol || String(gol.partida_id) !== String(req.params.id)) return res.redirect('/partidas');
  const partida = await Partida.findByPk(gol.partida_id);
  await sequelize.transaction(async (t) => {
    await Assistencia.destroy({ where: { gol_id: gol.id }, transaction: t });
    if (gol.time_id === partida.time_casa_id) partida.gols_casa = Math.max(0, partida.gols_casa - 1);
    else partida.gols_visitante = Math.max(0, partida.gols_visitante - 1);
    await gol.destroy({ transaction: t });
    await partida.save({ transaction: t });
  });
  res.flash('ok', 'Gol removido e placar ajustado.');
  res.redirect('/partidas/' + partida.id);
};

// ===== Súmula: cartões e melhor em campo =====
exports.adicionarCartao = async (req, res) => {
  const partida = await Partida.findByPk(req.params.id);
  if (!partida) return res.redirect('/partidas');
  const volta = '/partidas/' + partida.id;
  const { itens } = await montarElencos(partida);
  const jogador = itens.get(Number(req.body.jogador_id));
  const tipo = req.body.tipo;
  const minuto = inteiro(req.body.minuto);
  if (!jogador || !['amarelo', 'vermelho'].includes(tipo)) { res.flash('erro', 'Selecione o jogador e o tipo de cartão.'); return res.redirect(volta); }
  if (Number.isNaN(minuto) || (minuto !== null && (minuto < 0 || minuto > 200))) { res.flash('erro', 'Minuto inválido.'); return res.redirect(volta); }
  await Cartao.create({ partida_id: partida.id, jogador_id: jogador.id, time_id: jogador.time_id, tipo, minuto });
  res.flash('ok', `Cartão ${tipo} registrado para ${jogador.nome}.`);
  res.redirect(volta);
};

exports.removerCartao = async (req, res) => {
  const c = await Cartao.findByPk(req.params.cartaoId);
  if (!c || String(c.partida_id) !== String(req.params.id)) return res.redirect('/partidas');
  await c.destroy();
  res.flash('ok', 'Cartão removido.');
  res.redirect('/partidas/' + req.params.id);
};

exports.definirMvp = async (req, res) => {
  const partida = await Partida.findByPk(req.params.id);
  if (!partida) return res.redirect('/partidas');
  const volta = '/partidas/' + partida.id;
  if (!req.body.jogador_id) { await partida.update({ mvp_id: null }); res.flash('ok', 'Melhor em campo removido.'); return res.redirect(volta); }
  const { itens } = await montarElencos(partida);
  const j = itens.get(Number(req.body.jogador_id));
  if (!j) { res.flash('erro', 'O melhor em campo deve ser um jogador das equipes da partida.'); return res.redirect(volta); }
  await partida.update({ mvp_id: j.id });
  res.flash('ok', `${j.nome} é o melhor em campo.`);
  res.redirect(volta);
};

// Imagem (SVG) para compartilhar: ?tipo=resultado | escalacao
exports.imagem = async (req, res) => {
  const partida = await Partida.findByPk(req.params.id, { include: [...incluirTimes, { model: Temporada, as: 'temporada' }] });
  if (!partida) return res.status(404).send('Partida não encontrada');
  const base = { partida, casa: partida.casa, visitante: partida.visitante, temporada: partida.temporada };
  let svg;
  if (req.query.tipo === 'resultado') {
    const gols = await Gol.findAll({ where: { partida_id: partida.id }, include: [{ model: Jogador, as: 'autor' }], order: [['minuto', 'ASC'], ['id', 'ASC']] });
    const cartoes = await Cartao.findAll({ where: { partida_id: partida.id }, include: [{ model: Jogador, as: 'autor' }] });
    const mvp = partida.mvp_id ? await Jogador.findByPk(partida.mvp_id) : null;
    svg = cartaoImagem.resultado({ ...base, gols, cartoes, mvp });
  } else {
    const { lista, presencas } = await montarElencos(partida);
    const conf = new Set(presencas.filter((p) => p.status === 'confirmado').map((p) => p.jogador_id));
    const confirmados = conf.size > 0;
    const usar = confirmados ? lista.filter((j) => conf.has(j.id)) : lista;
    const porNumero = (a, b) => (a.numero_camisa === null) - (b.numero_camisa === null) || a.numero_camisa - b.numero_camisa || a.nome.localeCompare(b.nome);
    svg = cartaoImagem.escalacao({
      ...base, confirmados,
      elencos: { casa: usar.filter((j) => j.time_id === partida.time_casa_id).sort(porNumero), visitante: usar.filter((j) => j.time_id === partida.time_visitante_id).sort(porNumero) }
    });
  }
  res.type('image/svg+xml').set('Cache-Control', 'no-store').send(svg);
};
