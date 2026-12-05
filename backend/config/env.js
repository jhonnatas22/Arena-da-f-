const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const FRACOS = ['', 'segredo-apenas-para-desenvolvimento', 'troque_por_um_segredo_longo_e_aleatorio', 'troque-me', 'secret', 'changeme'];

// Segredo do JWT: usa o do .env se for forte; senão gera um aleatório e guarda em database/.segredo-jwt
function obterSegredo() {
  const s = process.env.JWT_SECRET || '';
  if (s.length >= 32 && !FRACOS.includes(s)) return s;
  const dir = path.join(__dirname, '..', '..', 'database');
  const arq = path.join(dir, '.segredo-jwt');
  try {
    const salvo = fs.readFileSync(arq, 'utf8').trim();
    if (salvo.length >= 32) return salvo;
  } catch (e) { /* ainda não existe */ }
  const novo = crypto.randomBytes(48).toString('hex');
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(arq, novo, { mode: 0o600 });
    console.log('Segurança: JWT_SECRET ausente ou fraco; foi gerado um segredo aleatório em database/.segredo-jwt.');
  } catch (e) { console.warn('Segurança: não foi possível gravar o segredo; usando um temporário (as sessões caem ao reiniciar).'); }
  return novo;
}

const bool = (v) => ['1', 'true', 'sim', 'yes'].includes(String(v || '').toLowerCase());

const noVercel = Boolean(process.env.VERCEL);
if (noVercel) {
  // Funções serverless não têm disco permanente: segredo e banco precisam vir de fora
  if (String(process.env.JWT_SECRET || '').length < 32 || FRACOS.includes(process.env.JWT_SECRET)) {
    throw new Error('Na Vercel defina a variável JWT_SECRET com pelo menos 32 caracteres aleatórios.');
  }
  if ((process.env.DB_DIALECT || 'sqlite').toLowerCase() !== 'mysql') {
    throw new Error('Na Vercel use um MySQL externo: defina DB_DIALECT=mysql, DB_HOST, DB_NAME, DB_USER e DB_PASSWORD.');
  }
}

module.exports = {
  noVercel,
  CRON_SECRET: process.env.CRON_SECRET || '',
  // fotos: 'disco' (padrão) ou 'db' (guardadas no banco; automático na Vercel)
  FOTOS_NO_BANCO: noVercel || String(process.env.STORAGE_FOTOS || '').toLowerCase() === 'db',
  JWT_SECRET: obterSegredo(),
  PORT: Number(process.env.PORT || 3000),
  isProd: process.env.NODE_ENV === 'production',
  isTest: process.env.NODE_ENV === 'test',
  FORCE_HTTPS: bool(process.env.FORCE_HTTPS),
  SENHAS_FRACAS: ['admin123', '123456', 'senha123', 'password', '12345678', 'admin'],
  UPLOAD_DIR: path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, '..', '..', 'frontend', 'public', 'uploads')),
  BACKUP_DIR: path.resolve(process.env.BACKUP_DIR || path.join(__dirname, '..', '..', 'backups')),
  BACKUP_MANTER: Number(process.env.BACKUP_MANTER || 14),
  BACKUP_INTERVALO_H: Number(process.env.BACKUP_INTERVALO_HORAS || 24),
  SMTP: process.env.SMTP_HOST ? {
    host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587),
    secure: bool(process.env.SMTP_SECURE),
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD || '' } : undefined,
    from: process.env.SMTP_FROM || process.env.SMTP_USER || 'no-reply@arenadafe.local'
  } : null
};
