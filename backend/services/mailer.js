const { SMTP } = require('../config/env');

let transporte = null;
const configurado = () => Boolean(SMTP) || Boolean(transporte);

// Permite injetar um transporte nos testes
function definirTransporte(t) { transporte = t; }

async function enviar({ para, assunto, texto }) {
  if (!transporte && SMTP) transporte = require('nodemailer').createTransport(SMTP);
  if (!transporte) return false;
  await transporte.sendMail({ from: SMTP ? SMTP.from : 'no-reply@arenadafe.local', to: para, subject: assunto, text: texto });
  return true;
}

module.exports = { enviar, configurado, definirTransporte };
