const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config/env');
const { Op } = require('sequelize');
const { Usuario, Jogador, Notificacao } = require('../models');

const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

async function carregarUsuario(req, res, next) {
  req.usuario = null;
  res.locals.usuarioAtual = null;
  res.locals.sinoTotal = 0;
  const token = req.cookies && req.cookies.token;
  if (token) {
    try {
      const payload = jwt.verify(token, JWT_SECRET);
      const u = await Usuario.findByPk(payload.id, { include: [{ model: Jogador, as: 'jogador' }] });
      // `v` invalida sessões antigas quando a senha muda
      if (u && u.ativo && u.aprovado && payload.v === versaoSenha(u)) {
        req.usuario = u;
        res.locals.usuarioAtual = u;
        const pendentes = u.perfil === 'admin' ? await Usuario.count({ where: { aprovado: false } }) : 0;
        res.locals.sinoTotal = pendentes + (await Notificacao.count({ where: { usuario_id: u.id, lida: false } }));
      }
    } catch (e) { /* token inválido ou expirado */ }
  }
  next();
}

const versaoSenha = (u) => String(u.senha_hash).slice(-12);

function exigirLogin(req, res, next) {
  if (!req.usuario) return res.redirect('/login');
  next();
}

// Senha temporária/fraca: só libera perfil, notificações e saída até a senha ser trocada
function exigirSenhaTrocada(req, res, next) {
  if (req.usuario && req.usuario.deve_trocar_senha && !['/perfil', '/perfil/senha', '/logout', '/notificacoes'].includes(req.path)) {
    res.flash('erro', 'Por segurança, defina uma nova senha antes de continuar.');
    return res.redirect('/perfil');
  }
  next();
}

function exigirAdmin(req, res, next) {
  if (!req.usuario) return res.redirect('/login');
  if (req.usuario.perfil !== 'admin') {
    return res.status(403).render('erro', {
      title: 'Acesso negado', codigo: 403,
      mensagem: 'Você não tem permissão para acessar esta página.'
    });
  }
  next();
}

function flash(req, res, next) {
  res.locals.flash = null;
  if (req.cookies && req.cookies.flash) {
    try { res.locals.flash = JSON.parse(req.cookies.flash); } catch (e) { /* ignora */ }
    res.clearCookie('flash');
  }
  res.flash = (tipo, msg) =>
    res.cookie('flash', JSON.stringify({ tipo, msg }), { maxAge: 15000, httpOnly: true, sameSite: 'lax' });
  next();
}

module.exports = { ah, carregarUsuario, exigirLogin, exigirSenhaTrocada, exigirAdmin, flash, versaoSenha };
