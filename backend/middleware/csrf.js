const crypto = require('crypto');
const { JWT_SECRET, isProd } = require('../config/env');

// Proteção CSRF: cookie aleatório + token derivado por HMAC, embutido automaticamente em todo <form method="post">
const assinar = (raw) => crypto.createHmac('sha256', JWT_SECRET).update('csrf:' + raw).digest('hex');
const iguais = (a, b) => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

function injetar(html, token) {
  html = html.replace(/<form\b([^>]*)>/gi, (m, attrs) => {
    if (!/method\s*=\s*["']?post/i.test(attrs)) return m;
    let a = attrs;
    // formulários multipart (upload) chegam antes do corpo ser lido: o token vai também na URL
    if (/multipart\/form-data/i.test(a)) {
      a = a.replace(/action\s*=\s*"([^"]*)"/i, (mm, url) => `action="${url}${url.includes('?') ? '&' : '?'}_csrf=${token}"`);
    }
    return `<form${a}><input type="hidden" name="_csrf" value="${token}">`;
  });
  return html.replace('</head>', `<meta name="csrf-token" content="${token}">\n</head>`);
}

function csrf(req, res, next) {
  let raw = req.cookies && req.cookies.csrf;
  if (!/^[a-f0-9]{64}$/.test(raw || '')) {
    raw = crypto.randomBytes(32).toString('hex');
    res.cookie('csrf', raw, { httpOnly: true, sameSite: 'lax', secure: isProd && req.secure });
  }
  const token = assinar(raw);
  res.locals.csrfToken = token;

  const original = res.render.bind(res);
  res.render = (view, opcoes, cb) => {
    if (typeof opcoes === 'function') { cb = opcoes; opcoes = {}; }
    original(view, opcoes, (err, html) => {
      if (err) return cb ? cb(err) : next(err);
      html = injetar(html, token);
      return cb ? cb(null, html) : res.send(html);
    });
  };

  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const enviado = req.get('x-csrf-token') || (req.body && req.body._csrf) || (req.query && req.query._csrf) || '';
  if (enviado && iguais(enviado, token)) return next();
  if (req.get('accept') && req.get('accept').includes('application/json')) return res.status(403).json({ erro: 'Sessão expirada. Recarregue a página.' });
  return res.status(403).render('erro', { title: 'Sessão expirada', codigo: 403, mensagem: 'Não foi possível confirmar a origem do formulário. Volte, recarregue a página e tente de novo.' });
}

module.exports = { csrf, injetar, assinar };
