const { Comunicado, Usuario } = require('../models');
const { texto } = require('../services/util');
const notif = require('../services/notificacoes');

const TIPOS = ['aviso', 'partida', 'horario', 'importante'];

exports.index = async (req, res) => {
  const comunicados = await Comunicado.findAll({ include: [{ model: Usuario, as: 'autor' }], order: [['createdAt', 'DESC']] });
  res.render('comunicados/index', { title: 'Avisos e comunicados', pagina: 'comunicados', comunicados, tipos: TIPOS });
};

exports.criar = async (req, res) => {
  const titulo = texto(req.body.titulo, 160);
  const mensagem = texto(req.body.mensagem, 4000);
  const tipo = TIPOS.includes(req.body.tipo) ? req.body.tipo : 'aviso';
  if (titulo.length < 3 || mensagem.length < 3) {
    res.flash('erro', 'Informe título e mensagem.');
    return res.redirect('/comunicados');
  }
  await Comunicado.create({ titulo, mensagem, tipo, autor_id: req.usuario.id });
  await notif.para.todos({ tipo: 'comunicado', titulo, mensagem: mensagem.slice(0, 200), link: '/comunicados' }, req.usuario.id);
  res.flash('ok', 'Comunicado publicado.');
  res.redirect('/comunicados');
};

exports.excluir = async (req, res) => {
  await Comunicado.destroy({ where: { id: req.params.id } });
  res.flash('ok', 'Comunicado excluído.');
  res.redirect('/comunicados');
};
