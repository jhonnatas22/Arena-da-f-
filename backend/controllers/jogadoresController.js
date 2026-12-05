const { Op } = require('sequelize');
const { sequelize, POSICOES, Usuario, Temporada, Time, Jogador, Partida, Presenca, Gol, Assistencia, Cartao } = require('../models');
const { removerFoto } = require('../middleware/upload');
const { texto, inteiro, dinheiro } = require('../services/util');
const { estatisticasJogadores } = require('../services/stats');

async function formDados(idAtual) {
  const usuarios = await Usuario.findAll({ where: { perfil: 'jogador', aprovado: true }, include: [{ model: Jogador, as: 'jogador' }], order: [['nome', 'ASC']] });
  return {
    times: (await Time.findAll({ include: [{ model: Temporada, as: 'temporada' }], order: [['nome', 'ASC']] }))
      .sort((a, b) => Number(b.temporada && b.temporada.status === 'ativa') - Number(a.temporada && a.temporada.status === 'ativa')),
    posicoes: POSICOES,
    contas: usuarios.filter((u) => !u.jogador || u.jogador.id === idAtual)
  };
}

exports.index = async (req, res) => {
  const where = {};
  const q = texto(req.query.q, 80);
  if (q) where.nome = { [Op.like]: `%${q}%` };
  if (req.query.time) where.time_id = Number(req.query.time) || 0;
  if (req.query.ativo === '1') where.ativo = true;
  if (req.query.ativo === '0') where.ativo = false;
  const jogadores = await Jogador.findAll({ where, include: [{ model: Time, as: 'time' }], order: [['nome', 'ASC']] });
  const times = await Time.findAll({ order: [['nome', 'ASC']] });
  res.render('jogadores/index', { title: 'Jogadores', pagina: 'jogadores', jogadores, times, filtro: { q, time: req.query.time || '', ativo: req.query.ativo || '' } });
};

exports.novo = async (req, res) => {
  const valores = { ativo: true };
  const uid = Number(req.query.usuario) || null;
  if (uid) {
    const u = await Usuario.findByPk(uid);
    if (u && u.perfil === 'jogador') { valores.usuario_id = u.id; valores.nome = u.nome; }
  }
  res.render('jogadores/form', { title: 'Novo jogador', pagina: 'jogadores', jogador: null, valores, erros: [], ...(await formDados(null)) });
};

async function validar(body, id) {
  const erros = [];
  const d = {
    nome: texto(body.nome, 120),
    posicao: texto(body.posicao, 20),
    numero_camisa: inteiro(body.numero_camisa),
    time_id: inteiro(body.time_id),
    usuario_id: inteiro(body.usuario_id),
    valor_mercado_raw: texto(body.valor_mercado, 30),
    ativo: body.ativo === 'on' || body.ativo === '1' || body.ativo === true
  };
  d.valor_mercado = d.valor_mercado_raw === '' ? null : dinheiro(d.valor_mercado_raw);
  if (d.valor_mercado !== null && (Number.isNaN(d.valor_mercado) || d.valor_mercado < 0 || d.valor_mercado > 99999999999999)) erros.push('Valor de mercado inválido. Exemplo: 100.000.000,00');
  if (d.nome.length < 3) erros.push('Informe o nome completo do jogador.');
  if (!POSICOES.includes(d.posicao)) erros.push('Selecione uma posição válida.');
  if (Number.isNaN(d.numero_camisa) || (d.numero_camisa !== null && (d.numero_camisa < 0 || d.numero_camisa > 99))) erros.push('Número da camisa deve ficar entre 0 e 99.');
  if (!d.time_id || Number.isNaN(d.time_id) || !(await Time.findByPk(d.time_id))) erros.push('Selecione a equipe do jogador.');
  if (d.usuario_id) {
    const conta = Number.isNaN(d.usuario_id) ? null : await Usuario.findByPk(d.usuario_id);
    const ocupada = conta ? await Jogador.findOne({ where: { usuario_id: conta.id, ...(id ? { id: { [Op.ne]: id } } : {}) } }) : null;
    if (!conta || conta.perfil !== 'jogador' || !conta.aprovado) erros.push('Conta de acesso inválida ou ainda não aprovada.');
    else if (ocupada) erros.push(`Esta conta já está vinculada ao jogador ${ocupada.nome}.`);
  }
  if (d.numero_camisa !== null && !Number.isNaN(d.numero_camisa) && d.time_id) {
    const dup = await Jogador.findOne({ where: { time_id: d.time_id, numero_camisa: d.numero_camisa, ...(id ? { id: { [Op.ne]: id } } : {}) } });
    if (dup) erros.push(`A camisa ${d.numero_camisa} já está em uso nesta equipe (${dup.nome}).`);
  }
  return { d, erros };
}

exports.criar = async (req, res) => {
  const { d, erros } = await validar(req.body, null);
  if (erros.length) {
    if (req.file) removerFoto(req.file.filename);
    return res.status(422).render('jogadores/form', { title: 'Novo jogador', pagina: 'jogadores', jogador: null, valores: d, erros, ...(await formDados(null)) });
  }
  await Jogador.create({
    nome: d.nome, posicao: d.posicao, numero_camisa: d.numero_camisa, valor_mercado: d.valor_mercado,
    time_id: d.time_id, ativo: d.ativo, usuario_id: d.usuario_id || null, foto: req.file ? req.file.filename : null
  });
  res.flash('ok', 'Jogador cadastrado com sucesso.');
  res.redirect('/jogadores');
};

exports.ver = async (req, res) => {
  const jogador = await Jogador.findByPk(req.params.id, { include: [{ model: Time, as: 'time' }, { model: Usuario, as: 'usuario' }] });
  if (!jogador) return res.status(404).render('erro', { title: 'Não encontrado', codigo: 404, mensagem: 'Jogador não encontrado.' });
  const stats = (await estatisticasJogadores()).find((s) => s.jogador.id === jogador.id);
  const historico = await Presenca.findAll({
    where: { jogador_id: jogador.id },
    include: [{ model: Partida, as: 'partida', include: [{ model: Time, as: 'casa' }, { model: Time, as: 'visitante' }] }]
  });
  historico.sort((a, b) => String(b.partida.data).localeCompare(String(a.partida.data)));
  res.render('jogadores/ver', { title: jogador.nome, pagina: 'jogadores', jogador, stats, historico });
};

exports.editar = async (req, res) => {
  const jogador = await Jogador.findByPk(req.params.id, { include: [{ model: Usuario, as: 'usuario' }] });
  if (!jogador) return res.redirect('/jogadores');
  res.render('jogadores/form', { title: 'Editar jogador', pagina: 'jogadores', jogador, valores: jogador.get(), erros: [], ...(await formDados(jogador.id)) });
};

exports.atualizar = async (req, res) => {
  const jogador = await Jogador.findByPk(req.params.id, { include: [{ model: Usuario, as: 'usuario' }] });
  if (!jogador) return res.redirect('/jogadores');
  const { d, erros } = await validar(req.body, jogador.id);
  if (erros.length) {
    if (req.file) removerFoto(req.file.filename);
    return res.status(422).render('jogadores/form', { title: 'Editar jogador', pagina: 'jogadores', jogador, valores: d, erros, ...(await formDados(jogador.id)) });
  }
  const fotoAntiga = jogador.foto;
  const timeAntigo = jogador.time_id;
  await sequelize.transaction(async (t) => {
    if (timeAntigo !== d.time_id) {
      await Time.update({ capitao_id: null }, { where: { id: timeAntigo, capitao_id: jogador.id }, transaction: t });
      await Time.update({ capitao2_id: null }, { where: { id: timeAntigo, capitao2_id: jogador.id }, transaction: t });
    }
    await jogador.update({
      nome: d.nome, posicao: d.posicao, numero_camisa: d.numero_camisa, valor_mercado: d.valor_mercado,
      time_id: d.time_id, ativo: d.ativo, usuario_id: d.usuario_id || null, foto: req.file ? req.file.filename : jogador.foto
    }, { transaction: t });
  });
  if (req.file && fotoAntiga) removerFoto(fotoAntiga);
  res.flash('ok', 'Jogador atualizado.');
  res.redirect('/jogadores/' + jogador.id);
};

exports.excluir = async (req, res) => {
  const jogador = await Jogador.findByPk(req.params.id, { include: [{ model: Usuario, as: 'usuario' }] });
  if (!jogador) return res.redirect('/jogadores');
  const [gols, assists, cartoes] = await Promise.all([
    Gol.count({ where: { jogador_id: jogador.id } }),
    Assistencia.count({ where: { jogador_id: jogador.id } }),
    Cartao.count({ where: { jogador_id: jogador.id } })
  ]);
  if (gols || assists || cartoes) {
    res.flash('erro', 'Este jogador possui gols, assistências ou cartões registrados e não pode ser excluído. Marque-o como inativo para preservar o histórico.');
    return res.redirect('/jogadores/' + jogador.id);
  }
  if (jogador.usuario && jogador.usuario.id === req.usuario.id) {
    res.flash('erro', 'Você não pode excluir o próprio usuário.');
    return res.redirect('/jogadores');
  }
  await sequelize.transaction(async (t) => {
    await Time.update({ capitao_id: null }, { where: { capitao_id: jogador.id }, transaction: t });
    await Time.update({ capitao2_id: null }, { where: { capitao2_id: jogador.id }, transaction: t });
    await Presenca.destroy({ where: { jogador_id: jogador.id }, transaction: t });
    await Partida.update({ mvp_id: null }, { where: { mvp_id: jogador.id }, transaction: t });
    await jogador.destroy({ transaction: t });
  });
  removerFoto(jogador.foto);
  res.flash('ok', 'Jogador excluído.');
  res.redirect('/jogadores');
};
