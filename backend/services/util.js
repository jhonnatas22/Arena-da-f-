const TZ = 'America/Maceio';

function hoje() {
  return new Date().toLocaleDateString('en-CA', { timeZone: TZ }); // YYYY-MM-DD
}
function mesAtual() { return hoje().slice(0, 7); }
function soDigitos(v) { return String(v || '').replace(/\D/g, ''); }
function texto(v, max = 255) { return String(v == null ? '' : v).trim().slice(0, max); }
function inteiro(v) {
  if (v === undefined || v === null || String(v).trim() === '') return null;
  const n = Number(v);
  return Number.isInteger(n) ? n : NaN;
}
function dinheiro(v) {
  const n = Number(String(v || '').replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}
function dataValida(v) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v || '')) return false;
  const d = new Date(v + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}
function mesValido(v) { return /^\d{4}-(0[1-9]|1[0-2])$/.test(v || ''); }
function emailValido(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v || ''); }

module.exports = { hoje, mesAtual, soDigitos, texto, inteiro, dinheiro, dataValida, mesValido, emailValido };
