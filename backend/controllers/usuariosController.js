const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const { Usuario, Jogador } = require('../models');
const { texto, emailValido } = require('../services/util');
const notif = require('../services/notificacoes');
const backup = require('../services/backup');
const { gerarLinkRedefinicao } = require('./authController');

async function dadosPagina(extra = {}) {
  const usuarios = await Usuario.findAll({ include: [{ model: Jogador, as: 'jogador' }], order: [['nome', 'ASC']] });
  const pedidosSenha = usuarios.filter((u) => u.aprovado && u.ativo && u.reset_solicitado_em);
  return { title: 'Usuários', pagina: 'usuarios', usuarios, pedidosSenha, backups: backup.listar(), backupSqlite: backup.ehSqlite(), linkGerado: null, erros: [], valores: { perfil: 'admin' }, ...extra };
}

exports.index = async (req, res) => res.render('usuarios/index', await dadosPagina());

// Admin gera o link de redefinição (válido por 24 h) para enviar à pessoa
exports.gerarLinkSenha = async (req, res) => {
  const u = await Usuario.findByPk(req.params.id);
  if (!u) return res.redirect('/usuarios');
  const link = await gerarLinkRedefinicao(req, u, 24);
  res.render('usuarios/index', await dadosPagina({ linkGerado: { nome: u.nome, url: link } }));
};

exports.baixarBackup = async (req, res) => {
  try {
    const b = await backup.criar();
    res.download(b.caminho, b.arquivo);
  } catch (e) {
    res.flash('erro', e.message);
    res.redirect('/usuarios');
  }
};

exports.criar = async (req, res) => {
  const d = { nome: texto(req.body.nome, 120), email: texto(req.body.email, 160).toLowerCase(), perfil: req.body.perfil === 'jogador' ? 'jogador' : 'admin' };
  const senha = String(req.body.senha || '');
  const erros = [];
  if (d.nome.length < 3) erros.push('Informe o nome.');
  if (!emailValido(d.email)) erros.push('E-mail inválido.');
  else if (await Usuario.findOne({ where: { email: d.email } })) erros.push('E-mail já cadastrado.');
  if (senha.length < 6) erros.push('A senha deve ter pelo menos 6 caracteres.');
  if (erros.length) {
    return res.status(422).render('usuarios/index', await dadosPagina({ erros, valores: d }));
  }
  await Usuario.create({ ...d, senha_hash: await bcrypt.hash(senha, 10) });
  res.flash('ok', 'Usuário cadastrado.');
  res.redirect('/usuarios');
};

exports.redefinirSenha = async (req, res) => {
  const u = await Usuario.findByPk(req.params.id);
  const senha = String(req.body.senha || '');
  if (!u || senha.length < 6) {
    res.flash('erro', 'Informe uma nova senha com pelo menos 6 caracteres.');
    return res.redirect('/usuarios');
  }
  u.senha_hash = await bcrypt.hash(senha, 10);
  u.reset_token_hash = null; u.reset_expira = null; u.reset_solicitado_em = null;
  await u.save();
  res.flash('ok', `Senha de ${u.nome} redefinida.`);
  res.redirect('/usuarios');
};

exports.alternarAtivo = async (req, res) => {
  const u = await Usuario.findByPk(req.params.id);
  if (!u) return res.redirect('/usuarios');
  if (u.id === req.usuario.id) {
    res.flash('erro', 'Você não pode desativar o próprio usuário.');
    return res.redirect('/usuarios');
  }
  u.ativo = !u.ativo;
  await u.save();
  res.flash('ok', `Usuário ${u.ativo ? 'ativado' : 'desativado'}.`);
  res.redirect('/usuarios');
};

// Volta para a página de origem (só caminhos internos)
const voltarPara = (req, padrao) => {
  const v = String((req.body && req.body.voltar) || '');
  return /^\/(?!\/)[\w\-\/?=&%.]*$/.test(v) ? v : padrao;
};

exports.aprovar = async (req, res) => {
  const u = await Usuario.findByPk(req.params.id);
  if (!u) return res.redirect(voltarPara(req, '/usuarios'));
  u.aprovado = true;
  u.ativo = true;
  await u.save();
  await notif.para.usuario(u.id, { tipo: 'conta', titulo: 'Sua conta foi aprovada', mensagem: 'Bem-vindo à Arena da Fé! O administrador vai vincular sua ficha de jogador.', link: '/' });
  res.flash('ok', `Acesso de ${u.nome} aprovado. Agora vincule uma ficha de jogador a esta conta (botão “Criar ficha”).`);
  res.redirect(voltarPara(req, '/usuarios'));
};

exports.recusar = async (req, res) => {
  const u = await Usuario.findByPk(req.params.id, { include: [{ model: Jogador, as: 'jogador' }] });
  if (!u || u.aprovado || u.jogador) {
    res.flash('erro', 'Só é possível recusar cadastros pendentes.');
    return res.redirect(voltarPara(req, '/usuarios'));
  }
  await u.destroy();
  res.flash('ok', 'Cadastro recusado e removido.');
  res.redirect(voltarPara(req, '/usuarios'));
};
