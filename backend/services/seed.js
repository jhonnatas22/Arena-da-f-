const bcrypt = require('bcryptjs');
const { Usuario, Time, Temporada } = require('../models');

const crypto = require('crypto');
const { SENHAS_FRACAS } = require('../config/env');

function senhaAleatoria() {
  const letras = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.randomBytes(14), (b) => letras[b % letras.length]).join('');
}

async function seed() {
  const email = (process.env.ADMIN_EMAIL || 'admin@arenadafe.com').toLowerCase();
  let senha = process.env.ADMIN_PASSWORD || '';
  const total = await Usuario.count({ where: { perfil: 'admin' } });
  if (total === 0) {
    const gerada = !senha || senha.length < 8 || SENHAS_FRACAS.includes(senha.toLowerCase());
    if (gerada) senha = senhaAleatoria();
    await Usuario.create({
      nome: process.env.ADMIN_NOME || 'Administrador',
      email,
      senha_hash: await bcrypt.hash(senha, 10),
      perfil: 'admin',
      deve_trocar_senha: gerada
    });
    console.log(`Administrador inicial criado: ${email}`);
    if (gerada) console.log(`>>> Senha temporária (aparece só agora; será exigida a troca no primeiro acesso): ${senha}`);
  }
  // Recuperação de acesso: ADMIN_REDEFINIR=true + ADMIN_PASSWORD definem de novo a senha do admin.
  // Remova ADMIN_REDEFINIR depois de entrar, para não sobrescrever a senha a cada inicialização.
  if (total > 0 && ['1', 'true', 'sim'].includes(String(process.env.ADMIN_REDEFINIR || '').toLowerCase())) {
    if (senha.length < 8 || SENHAS_FRACAS.includes(senha.toLowerCase())) {
      console.log('ADMIN_REDEFINIR ignorado: ADMIN_PASSWORD ausente, curta ou fraca.');
    } else {
      const alvo = (await Usuario.findOne({ where: { perfil: 'admin', email } }))
        || (await Usuario.findOne({ where: { perfil: 'admin' }, order: [['id', 'ASC']] }));
      alvo.email = email;
      alvo.senha_hash = await bcrypt.hash(senha, 10);
      alvo.deve_trocar_senha = false;
      await alvo.save();
      console.log(`Senha do administrador redefinida: ${email}`);
    }
  }
  // Admins que ainda usam uma senha fraca conhecida (ex.: admin123) precisam trocá-la
  const admins = await Usuario.findAll({ where: { perfil: 'admin', deve_trocar_senha: false } });
  for (const a of admins) {
    for (const fraca of SENHAS_FRACAS) {
      if (await bcrypt.compare(fraca, a.senha_hash)) { a.deve_trocar_senha = true; await a.save(); console.log(`Segurança: ${a.email} usa senha fraca; troca obrigatória no próximo acesso.`); break; }
    }
  }
  const padroes = [
    { nome: 'Time Vermelho', cor: '#dc2626', escudo: '🔴' },
    { nome: 'Time Azul', cor: '#1d4ed8', escudo: '🔵' }
  ];
  if ((await Time.count()) === 0) {
    const ativa = await Temporada.findOne({ where: { status: 'ativa' }, order: [['id', 'DESC']] });
    for (const t of padroes) await Time.create({ ...t, temporada_id: ativa ? ativa.id : null });
  }
}

module.exports = seed;
