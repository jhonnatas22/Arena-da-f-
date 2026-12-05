const fs = require('fs');
const path = require('path');
const { sequelize } = require('../models');
const { BACKUP_DIR, BACKUP_MANTER, BACKUP_INTERVALO_H } = require('../config/env');

const ehSqlite = () => sequelize.getDialect() === 'sqlite';
const pad = (n) => String(n).padStart(2, '0');

function listar() {
  try {
    return fs.readdirSync(BACKUP_DIR).filter((f) => /^arena-.*\.sqlite$/.test(f)).map((f) => {
      const st = fs.statSync(path.join(BACKUP_DIR, f));
      return { arquivo: f, tamanho: st.size, criado: st.mtime };
    }).sort((a, b) => b.criado - a.criado);
  } catch (e) { return []; }
}

// Cópia consistente do banco SQLite (VACUUM INTO), mesmo com o sistema em uso
async function criar() {
  if (!ehSqlite()) throw new Error('Backup automático disponível apenas para SQLite. No MySQL use mysqldump.');
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const d = new Date();
  const nome = `arena-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}${String(d.getMilliseconds()).padStart(3, '0')}.sqlite`;
  const destino = path.join(BACKUP_DIR, nome);
  await sequelize.query('VACUUM INTO ?', { replacements: [destino] });
  limpar();
  return { arquivo: nome, caminho: destino };
}

function limpar() {
  listar().slice(BACKUP_MANTER).forEach((b) => { try { fs.unlinkSync(path.join(BACKUP_DIR, b.arquivo)); } catch (e) { /* ignora */ } });
}

async function garantirRecente() {
  if (!ehSqlite()) return;
  const ultimo = listar()[0];
  if (!ultimo || Date.now() - ultimo.criado.getTime() > BACKUP_INTERVALO_H * 3600 * 1000) {
    try { const b = await criar(); console.log('Backup criado:', b.arquivo); } catch (e) { console.error('Falha no backup:', e.message); }
  }
}

function agendar() {
  garantirRecente();
  const t = setInterval(garantirRecente, 60 * 60 * 1000);
  t.unref();
  return t;
}

module.exports = { criar, listar, agendar, garantirRecente, BACKUP_DIR, ehSqlite };
