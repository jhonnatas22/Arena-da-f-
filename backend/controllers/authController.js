const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { JWT_SECRET, isProd, SENHAS_FRACAS } = require('../config/env');
const { Op } = require('sequelize');
const { Usuario } = require('../models');
const { texto, emailValido } = require('../services/util');
const { versaoSenha } = require('../middleware/auth');
const notif = require('../services/notificacoes');
const mailer = require('../services/mailer');

function emitirSessao(req, res, usuario) {
  const token = jwt.sign({ id: usuario.id, v: versaoSenha(usuario) }, JWT_SECRET, { expiresIn: '8h' });
  res.cookie('token', token, { httpOnly: true, sameSite: 'lax', secure: isProd && req.secure, maxAge: 8 * 60 * 60 * 1000 });
}
const hash = (t) => crypto.createHash('sha256').update(t).digest('hex');
const senhaFraca = (s) => s.length < 6 || SENHAS_FRACAS.includes(s.toLowerCase());

const cadastros = new Map(); // limite de cadastros por IP
function limiteCadastro(ip) {
  const t = cadastros.get(ip);
  if (!t || Date.now() > t.expira) { cadastros.set(ip, { n: 1, expira: Date.now() + 60 * 60 * 1000 }); return false; }
  t.n++;
  return t.n > 10;
}

// Limitador simples de tentativas de login (em memória)
const tentativas = new Map();
const JANELA = 15 * 60 * 1000;
const MAX = 10;

function bloqueado(ip) {
  const t = tentativas.get(ip);
  if (!t) return false;
  if (Date.now() > t.expira) { tentativas.delete(ip); return false; }
  return t.n >= MAX;
}
function falha(ip) {
  const t = tentativas.get(ip);
  if (!t || Date.now() > t.expira) tentativas.set(ip, { n: 1, expira: Date.now() + JANELA });
  else t.n++;
}

exports.formLogin = (req, res) => {
  if (req.usuario) return res.redirect('/');
  res.render('login', { title: 'Entrar', email: '' });
};

exports.login = async (req, res) => {
  const email = texto(req.body.email, 160).toLowerCase();
  const senha = String(req.body.senha || '');
  if (bloqueado(req.ip)) {
    return res.status(429).render('login', { title: 'Entrar', email, erro: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' });
  }
  const usuario = email ? await Usuario.findOne({ where: { email } }) : null;
  const ok = usuario && (await bcrypt.compare(senha, usuario.senha_hash)) && usuario.ativo;
  if (!ok) {
    falha(req.ip);
    return res.status(401).render('login', { title: 'Entrar', email, erro: 'E-mail ou senha inválidos.' });
  }
  if (!usuario.aprovado) {
    return res.status(403).render('login', { title: 'Entrar', email, erro: 'Seu cadastro ainda está aguardando a aprovação do administrador.' });
  }
  tentativas.delete(req.ip);
  emitirSessao(req, res, usuario);
  res.redirect(usuario.deve_trocar_senha ? '/perfil' : '/');
};

exports.logout = (req, res) => {
  res.clearCookie('token');
  res.redirect('/login');
};

exports.perfil = async (req, res) => {
  res.render('perfil', { title: 'Meu perfil', pagina: 'perfil' });
};

exports.alterarSenha = async (req, res) => {
  const { senha_atual, nova_senha, confirmar } = req.body;
  if (!(await bcrypt.compare(String(senha_atual || ''), req.usuario.senha_hash))) {
    res.flash('erro', 'Senha atual incorreta.');
  } else if (String(nova_senha || '').length < 6) {
    res.flash('erro', 'A nova senha deve ter pelo menos 6 caracteres.');
  } else if (SENHAS_FRACAS.includes(String(nova_senha).toLowerCase()) || nova_senha === senha_atual) {
    res.flash('erro', 'Escolha uma senha diferente da atual e que não seja uma senha comum (como admin123).');
  } else if (nova_senha !== confirmar) {
    res.flash('erro', 'A confirmação não confere com a nova senha.');
  } else {
    req.usuario.senha_hash = await bcrypt.hash(nova_senha, 10);
    req.usuario.deve_trocar_senha = false;
    await req.usuario.save();
    emitirSessao(req, res, req.usuario); // a sessão antiga deixa de valer; mantém esta
    res.flash('ok', 'Senha alterada com sucesso.');
  }
  res.redirect('/perfil');
};

exports.formCadastro = (req, res) => {
  if (req.usuario) return res.redirect('/');
  res.render('cadastro', { title: 'Criar conta', valores: {}, erros: [] });
};

exports.cadastrar = async (req, res) => {
  const d = { nome: texto(req.body.nome, 120), email: texto(req.body.email, 160).toLowerCase() };
  const senha = String(req.body.senha || '');
  const erros = [];
  if (limiteCadastro(req.ip)) erros.push('Muitas tentativas de cadastro. Tente novamente mais tarde.');
  if (d.nome.length < 3) erros.push('Informe seu nome completo.');
  if (!emailValido(d.email)) erros.push('Informe um e-mail válido.');
  else if (await Usuario.findOne({ where: { email: d.email } })) erros.push('Este e-mail já possui cadastro.');
  if (senha.length < 6) erros.push('A senha deve ter pelo menos 6 caracteres.');
  if (senha !== String(req.body.confirmar || '')) erros.push('A confirmação não confere com a senha.');
  if (erros.length) return res.status(422).render('cadastro', { title: 'Criar conta', valores: d, erros });
  await Usuario.create({ nome: d.nome, email: d.email, senha_hash: await bcrypt.hash(senha, 10), perfil: 'jogador', aprovado: false });
  res.flash('ok', 'Cadastro enviado! Assim que o administrador aprovar, você poderá entrar com seu e-mail e senha.');
  res.redirect('/login');
};

// ===== Esqueci minha senha =====
const pedidos = new Map(); // limite por IP
function limitePedido(ip) {
  const t = pedidos.get(ip);
  if (!t || Date.now() > t.expira) { pedidos.set(ip, { n: 1, expira: Date.now() + 60 * 60 * 1000 }); return false; }
  t.n++;
  return t.n > 5;
}

const baseUrl = (req) => `${req.protocol}://${req.get('host')}`;

// Cria um link de uso único; devolve a URL. `horas` = validade.
async function gerarLinkRedefinicao(req, usuario, horas) {
  const token = crypto.randomBytes(32).toString('hex');
  usuario.reset_token_hash = hash(token);
  usuario.reset_expira = new Date(Date.now() + horas * 3600 * 1000);
  await usuario.save();
  return `${baseUrl(req)}/redefinir/${token}`;
}
exports.gerarLinkRedefinicao = gerarLinkRedefinicao;

exports.formEsqueci = (req, res) => res.render('esqueci', { title: 'Esqueci minha senha', erro: null });

exports.esqueci = async (req, res) => {
  const email = texto(req.body.email, 160).toLowerCase();
  if (limitePedido(req.ip)) return res.status(429).render('esqueci', { title: 'Esqueci minha senha', erro: 'Muitas solicitações. Tente novamente mais tarde.' });
  const u = emailValido(email) ? await Usuario.findOne({ where: { email } }) : null;
  if (u && u.ativo && u.aprovado) {
    u.reset_solicitado_em = new Date();
    if (mailer.configurado()) {
      const link = await gerarLinkRedefinicao(req, u, 1);
      try {
        await mailer.enviar({ para: u.email, assunto: 'Arena da Fé · redefinir senha', texto: `Olá, ${u.nome}!\n\nPara criar uma nova senha acesse (válido por 1 hora):\n${link}\n\nSe não foi você, ignore esta mensagem.` });
      } catch (e) { console.error('Falha ao enviar e-mail:', e.message); u.reset_token_hash = null; u.reset_expira = null; await u.save(); }
    } else {
      await u.save();
      await notif.para.admins({ tipo: 'senha', titulo: `${u.nome} pediu para redefinir a senha`, mensagem: 'Gere o link em Usuários e envie à pessoa.', link: '/usuarios#senhas', chave: `senha-${u.id}-${new Date().toISOString().slice(0, 10)}` });
    }
  }
  // Resposta igual exista ou não o e-mail (não revela quem tem conta)
  res.flash('ok', mailer.configurado()
    ? 'Se o e-mail estiver cadastrado, enviaremos um link para criar uma nova senha.'
    : 'Pedido registrado. O administrador vai te enviar um link para criar uma nova senha.');
  res.redirect('/login');
};

async function usuarioPorToken(token) {
  if (!/^[a-f0-9]{64}$/.test(token || '')) return null;
  return Usuario.findOne({ where: { reset_token_hash: hash(token), reset_expira: { [Op.gt]: new Date() } } });
}

exports.formRedefinir = async (req, res) => {
  const u = await usuarioPorToken(req.params.token);
  if (!u) return res.status(410).render('esqueci', { title: 'Link inválido', erro: 'Este link expirou ou já foi usado. Peça um novo.' });
  res.render('redefinir', { title: 'Nova senha', token: req.params.token, nome: u.nome, erros: [] });
};

exports.redefinir = async (req, res) => {
  const u = await usuarioPorToken(req.params.token);
  if (!u) return res.status(410).render('esqueci', { title: 'Link inválido', erro: 'Este link expirou ou já foi usado. Peça um novo.' });
  const senha = String(req.body.senha || '');
  const erros = [];
  if (senhaFraca(senha)) erros.push('Use pelo menos 6 caracteres e evite senhas comuns (como admin123).');
  if (senha !== String(req.body.confirmar || '')) erros.push('A confirmação não confere com a senha.');
  if (erros.length) return res.status(422).render('redefinir', { title: 'Nova senha', token: req.params.token, nome: u.nome, erros });
  u.senha_hash = await bcrypt.hash(senha, 10);
  u.reset_token_hash = null; u.reset_expira = null; u.reset_solicitado_em = null; u.deve_trocar_senha = false;
  await u.save();
  res.flash('ok', 'Senha alterada! Entre com a nova senha.');
  res.redirect('/login');
};
