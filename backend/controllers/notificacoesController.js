const { Op } = require('sequelize');
const { Usuario, Notificacao } = require('../models');

// Dados do sino: cadastros pendentes (só admin) + notificações do usuário
exports.listar = async (req, res) => {
  const admin = req.usuario.perfil === 'admin';
  const itens = await Notificacao.findAll({ where: { usuario_id: req.usuario.id }, order: [['createdAt', 'DESC']], limit: 15 });
  const naoLidas = await Notificacao.count({ where: { usuario_id: req.usuario.id, lida: false } });
  let cadastros = []; let totalCadastros = 0;
  if (admin) {
    totalCadastros = await Usuario.count({ where: { aprovado: false } });
    cadastros = (await Usuario.findAll({ where: { aprovado: false }, order: [['createdAt', 'DESC']], limit: 10 }))
      .map((u) => ({ id: u.id, nome: u.nome, email: u.email, quando: u.createdAt }));
  }
  res.json({
    total: totalCadastros + naoLidas, naoLidas, totalCadastros, cadastros,
    itens: itens.map((n) => ({ id: n.id, tipo: n.tipo, titulo: n.titulo, mensagem: n.mensagem, link: n.link, lida: n.lida, quando: n.createdAt }))
  });
};

exports.marcarLida = async (req, res) => {
  await Notificacao.update({ lida: true }, { where: { id: req.params.id, usuario_id: req.usuario.id } });
  res.json({ ok: true });
};

exports.marcarTodas = async (req, res) => {
  await Notificacao.update({ lida: true }, { where: { usuario_id: req.usuario.id, lida: false } });
  res.json({ ok: true });
};

// Limpeza: apaga lidas com mais de 60 dias
exports.limparAntigas = () => Notificacao.destroy({ where: { lida: true, createdAt: { [Op.lt]: new Date(Date.now() - 60 * 24 * 3600 * 1000) } } });
