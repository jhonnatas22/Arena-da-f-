const path = require('path');
const { PORT, isProd, isTest, FORCE_HTTPS, UPLOAD_DIR, CRON_SECRET, noVercel } = require('./config/env');
const express = require('express');
const cookieParser = require('cookie-parser');
const { sequelize } = require('./models');
const seed = require('./services/seed');
const migrar = require('./services/migrate');
const { carregarUsuario, flash } = require('./middleware/auth');
const { csrf } = require('./middleware/csrf');
const backup = require('./services/backup');
const { Foto } = require('./models');
const notif = require('./services/notificacoes');
const routes = require('./routes');

const app = express();
const raiz = path.join(__dirname, '..');

app.set('trust proxy', 1);

// Verificação de saúde (Render e similares): responde antes de qualquer redirecionamento ou login
app.get('/saude', (req, res) => res.type('text').send('ok'));
app.set('view engine', 'ejs');
app.set('views', path.join(raiz, 'frontend', 'views'));
app.disable('x-powered-by');

// Redireciona para HTTPS quando configurado (atrás de proxy, req.secure vem de X-Forwarded-Proto)
if (FORCE_HTTPS) {
  app.use((req, res, next) => (req.secure ? next() : res.redirect(301, 'https://' + req.get('host') + req.originalUrl)));
}

// Cabeçalhos de segurança
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'", "script-src 'self' https://cdn.jsdelivr.net",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob:", "connect-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'self'"
  ].join('; '));
  if (req.secure) res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  next();
});

app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: isProd ? '7d' : 0 })); // fotos em disco (pode ser disco persistente)
// fotos guardadas no banco (STORAGE_FOTOS=db ou Vercel)
app.get('/uploads/:nome', async (req, res, next) => {
  try {
    const f = await Foto.findOne({ where: { nome: path.basename(req.params.nome) } });
    if (!f) return next();
    res.set({ 'Content-Type': f.mime, 'Cache-Control': 'public, max-age=604800, immutable', 'X-Content-Type-Options': 'nosniff' }).send(Buffer.from(f.dados));
  } catch (e) { next(e); }
});

// Tarefa agendada (Vercel Cron): lembretes de presença e limpeza. Exige CRON_SECRET.
app.get('/cron/lembretes', async (req, res) => {
  if (!CRON_SECRET) return res.status(404).send('Não encontrado');
  if (req.get('authorization') !== `Bearer ${CRON_SECRET}`) return res.status(401).send('Não autorizado');
  const enviados = await notif.lembretesDePresenca();
  const apagadas = await require('./controllers/notificacoesController').limparAntigas();
  res.json({ ok: true, lembretes: enviados, notificacoesApagadas: apagadas });
});
app.use(express.static(path.join(raiz, 'frontend', 'public'), { maxAge: isProd ? '1d' : 0 }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));
app.use(cookieParser());
app.use(flash);
app.use(carregarUsuario);
app.use(csrf); // depois do usuário: a página de erro precisa saber quem está logado

// Helpers disponíveis em todas as views
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
Object.assign(app.locals, {
  pagina: '',
  fmtData: (d) => { if (!d) return '—'; const [y, m, dd] = String(d).slice(0, 10).split('-'); return `${dd}/${m}/${y}`; },
  fmtDataHora: (d) => new Date(d).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }),
  fmtValorCurto: (v) => {
    const n = Number(v || 0);
    if (!n) return '—';
    if (n >= 1e9) return `R$ ${(n / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ${n >= 2e9 ? 'bilhões' : 'bilhão'}`;
    if (n >= 1e6) return `R$ ${(n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ${n >= 2e6 ? 'milhões' : 'milhão'}`;
    return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  },
  fmtMoedaInput: (v) => (v === null || v === undefined || v === '' ? '' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: true })),
  fmtMedia: (v) => (v === null || v === undefined ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })),
  fmtMoeda: (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }),
  fmtMes: (ref) => { const [y, m] = String(ref).split('-'); return `${MESES[Number(m) - 1]}/${y}`; },
  fmtTelefone: (t) => {
    const s = String(t || '').replace(/\D/g, '');
    if (s.length === 11) return `(${s.slice(0, 2)}) ${s.slice(2, 7)}-${s.slice(7)}`;
    if (s.length === 10) return `(${s.slice(0, 2)}) ${s.slice(2, 6)}-${s.slice(6)}`;
    return t || '—';
  },
  iniciais: (nome) => String(nome || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('')
});

app.use(routes);

app.use((req, res) => {
  res.status(404).render('erro', { title: 'Página não encontrada', codigo: 404, mensagem: 'A página que você procura não existe.' });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  const mensagem = isProd ? 'Ocorreu um erro inesperado. Tente novamente.' : err.message;
  res.status(500).render('erro', { title: 'Erro', codigo: 500, mensagem });
});

// Prepara o banco (tabelas, migrações, administrador inicial). Também usado pela função serverless.
async function preparar() {
  await sequelize.authenticate();
  await sequelize.sync();
  await migrar();
  await seed();
}

async function iniciar(porta = PORT) {
  await preparar();
  if (!isTest && !noVercel) { backup.agendar(); notif.agendarLembretes(); }
  return new Promise((resolve) => {
    const servidor = app.listen(porta, () => { console.log(`Arena da Fé rodando em http://localhost:${servidor.address().port}`); resolve(servidor); });
  });
}

if (require.main === module) {
  iniciar().catch((e) => { console.error('Falha ao iniciar:', e); process.exit(1); });
}

module.exports = { app, iniciar, preparar };
