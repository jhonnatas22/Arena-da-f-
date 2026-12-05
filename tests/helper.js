const os = require('os');
const path = require('path');
const fs = require('fs');

// Ambiente isolado: banco SQLite e backups em pasta temporária
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'arena-test-'));
process.env.NODE_ENV = 'test';
process.env.SQLITE_PATH = path.join(tmp, 'teste.sqlite');
process.env.BACKUP_DIR = path.join(tmp, 'backups');
process.env.JWT_SECRET = 'x'.repeat(48) + 'teste';
process.env.ADMIN_EMAIL = 'admin@teste.com';
process.env.ADMIN_PASSWORD = 'Senha-Forte-123';

const { iniciar } = require('../backend/app');

class Cliente {
  constructor(base) { this.base = base; this.cookies = {}; this.token = ''; }
  guardar(res) {
    (res.headers.getSetCookie ? res.headers.getSetCookie() : []).forEach((c) => {
      const [par] = c.split(';'); const i = par.indexOf('='); const k = par.slice(0, i); const v = par.slice(i + 1);
      if (v === '' || /expires=Thu, 01 Jan 1970/i.test(c)) delete this.cookies[k]; else this.cookies[k] = v;
    });
  }
  cab(extra = {}) { return { cookie: Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join('; '), ...extra }; }
  async get(url, opcoes = {}) {
    const res = await fetch(this.base + url, { redirect: 'manual', headers: this.cab(opcoes.headers) });
    this.guardar(res);
    const html = await res.text();
    const m = html.match(/name="csrf-token" content="([a-f0-9]+)"/);
    if (m) this.token = m[1];
    return { status: res.status, location: res.headers.get('location'), html, res };
  }
  async post(url, dados = {}, { semToken = false, json = false } = {}) {
    if (!this.token && !semToken) await this.get('/login');
    const corpo = new URLSearchParams(semToken ? dados : { _csrf: this.token, ...dados });
    const res = await fetch(this.base + url, {
      method: 'POST', redirect: 'manual', body: corpo,
      headers: this.cab({ 'content-type': 'application/x-www-form-urlencoded', ...(json ? { accept: 'application/json', 'x-csrf-token': this.token } : {}) })
    });
    this.guardar(res);
    const html = await res.text();
    return { status: res.status, location: res.headers.get('location'), html, res };
  }
  async json(url) {
    const r = await this.get(url, { headers: { accept: 'application/json' } });
    return JSON.parse(r.html);
  }
  async entrar(email, senha) {
    await this.get('/login');
    return this.post('/login', { email, senha });
  }
}

async function subir() {
  const servidor = await iniciar(0);
  const base = `http://127.0.0.1:${servidor.address().port}`;
  return { servidor, base, novoCliente: () => new Cliente(base), tmp };
}

module.exports = { subir, Cliente, tmp };
