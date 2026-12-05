// Gera imagens (SVG 1080x1350) para compartilhar: resultado e escalação.
const W = 1080; const H = 1350;
const FONTE = "'Arial Narrow','Helvetica Neue',Arial,'Liberation Sans',sans-serif";
const ESCUDO = 'M50 4 92 18v38c0 28-17 47-42 58C25 103 8 84 8 56V18z';

const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const corSegura = (c) => (/^#[0-9a-fA-F]{3,8}$/.test(c || '') ? c : '#d71920');
const cortar = (t, n) => { t = String(t || ''); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };

function luminancia(hex) {
  let h = corSegura(hex).slice(1);
  if (h.length < 6) h = h.split('').map((c) => c + c).join('');
  const [r, g, b] = [0, 2, 4].map((i) => { const v = parseInt(h.substr(i, 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const textoSobre = (cor) => (luminancia(cor) > 0.42 ? '#0a1a44' : '#ffffff');

function brasao(cx, topo, largura, time, idx) {
  const cor = corSegura(time.cor); const alt = largura * 1.2; const esq = cx - largura / 2; const k = largura / 100;
  return `<g transform="translate(${esq} ${topo}) scale(${k})">
    <path d="${ESCUDO}" fill="#fff" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>
    <clipPath id="cl${idx}"><path d="${ESCUDO}"/></clipPath>
    <g clip-path="url(#cl${idx})"><rect width="100" height="120" fill="${cor}"/><path d="M-10 86 110 24v28L-10 114z" fill="#000" opacity=".28"/><path d="M0 0h50v120H0z" fill="#fff" opacity=".13"/></g>
    <path d="M50 11 85 23v33c0 23-14 40-35 50C29 96 15 79 15 56V23z" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.6"/>
  </g>
  <text x="${cx}" y="${topo + alt * 0.58}" font-size="${largura * 0.42}" text-anchor="middle" dominant-baseline="middle">${esc(time.escudo)}</text>`;
}

function moldura(titulo, subtitulo, corpo) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${FONTE}">
  <defs>
    <linearGradient id="fundo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#10286b"/><stop offset="1" stop-color="#0a1a44"/></linearGradient>
    <pattern id="listras" width="120" height="120" patternUnits="userSpaceOnUse" patternTransform="rotate(25)"><rect width="46" height="120" fill="#fff" opacity=".035"/></pattern>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#fundo)"/><rect width="${W}" height="${H}" fill="url(#listras)"/>
  <rect x="0" y="0" width="${W}" height="14" fill="#d71920"/><rect x="0" y="14" width="${W}" height="6" fill="#ffd21f"/>
  <circle cx="90" cy="92" r="42" fill="#ffd21f"/><circle cx="90" cy="92" r="30" fill="none" stroke="#0a1a44" stroke-width="5"/><path d="m90 74 17 12-6.5 20h-21L73 86z" fill="#0a1a44"/>
  <text x="150" y="92" font-size="52" font-weight="800" fill="#fff" letter-spacing="1">ARENA DA FÉ</text>
  <text x="150" y="122" font-size="22" fill="#fff" opacity=".75">Unidos pela fé. Movidos pelo futebol.</text>
  <text x="${W - 60}" y="96" font-size="44" font-weight="800" fill="#ffd21f" text-anchor="end" letter-spacing="3">${esc(titulo)}</text>
  <text x="${W - 60}" y="128" font-size="24" fill="#fff" opacity=".8" text-anchor="end">${esc(subtitulo)}</text>
  ${corpo}
  <rect x="0" y="${H - 70}" width="${W}" height="70" fill="#000" opacity=".28"/>
  <text x="${W / 2}" y="${H - 28}" font-size="24" fill="#fff" opacity=".85" text-anchor="middle">Arena da Fé · Unidos pela fé. Movidos pelo futebol.</text>
</svg>`;
}

const fmtData = (d) => { const [y, m, dd] = String(d).slice(0, 10).split('-'); return `${dd}/${m}/${y}`; };

function resultado({ partida, casa, visitante, gols, cartoes, mvp, temporada }) {
  const meta = `${temporada ? temporada.nome + ' · ' : ''}${fmtData(partida.data)} · ${partida.horario} · ${cortar(partida.local, 38)}`;
  let c = `<text x="${W / 2}" y="215" font-size="28" fill="#fff" opacity=".85" text-anchor="middle">${esc(meta)}</text>`;
  c += brasao(250, 260, 230, casa, 1) + brasao(W - 250, 260, 230, visitante, 2);
  c += `<text x="${W / 2}" y="470" font-size="190" font-weight="800" fill="#fff" text-anchor="middle">${partida.gols_casa}<tspan fill="#ffd21f" font-size="90" dx="14" dy="-34">x</tspan><tspan dx="14" dy="34">${partida.gols_visitante}</tspan></text>`;
  c += `<text x="250" y="590" font-size="44" font-weight="800" fill="#fff" text-anchor="middle">${esc(cortar(casa.nome.toUpperCase(), 16))}</text>`;
  c += `<text x="${W - 250}" y="590" font-size="44" font-weight="800" fill="#fff" text-anchor="middle">${esc(cortar(visitante.nome.toUpperCase(), 16))}</text>`;
  c += `<text x="${W / 2}" y="590" font-size="26" fill="#fff" opacity=".6" text-anchor="middle">FIM DE JOGO</text>`;

  // gols de cada lado
  const lado = (timeId) => gols.filter((g) => g.time_id === timeId).map((g) => `${cortar(g.autor.nome, 20)}${g.contra ? ' (contra)' : ''}${g.minuto !== null && g.minuto !== undefined ? ` ${g.minuto}'` : ''}`);
  const colunas = [[250, lado(casa.id)], [W - 250, lado(visitante.id)]];
  c += `<line x1="${W / 2}" y1="640" x2="${W / 2}" y2="930" stroke="#fff" stroke-opacity=".2" stroke-width="2"/>`;
  colunas.forEach(([x, lista]) => {
    c += `<text x="${x}" y="660" font-size="26" font-weight="700" fill="#ffd21f" text-anchor="middle" letter-spacing="2">GOLS</text>`;
    if (!lista.length) c += `<text x="${x}" y="712" font-size="28" fill="#fff" opacity=".5" text-anchor="middle">—</text>`;
    lista.slice(0, 6).forEach((t, i) => { c += `<text x="${x}" y="${712 + i * 42}" font-size="32" fill="#fff" text-anchor="middle">${esc(t)}</text>`; });
    if (lista.length > 6) c += `<text x="${x}" y="${712 + 6 * 42}" font-size="26" fill="#fff" opacity=".7" text-anchor="middle">+${lista.length - 6}</text>`;
  });

  let y = 980;
  const ams = cartoes.filter((k) => k.tipo === 'amarelo'); const vms = cartoes.filter((k) => k.tipo === 'vermelho');
  if (mvp) {
    c += `<rect x="90" y="${y}" width="${W - 180}" height="120" rx="22" fill="#ffd21f"/>`;
    c += `<path transform="translate(135 ${y + 22}) scale(3.1)" d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z" fill="#0a1a44"/>`;
    c += `<text x="240" y="${y + 50}" font-size="26" font-weight="700" fill="#0a1a44" letter-spacing="2">MELHOR EM CAMPO</text>`;
    c += `<text x="240" y="${y + 96}" font-size="46" font-weight="800" fill="#0a1a44">${esc(cortar(mvp.nome, 24))}</text>`;
    y += 150;
  }
  if (cartoes.length) {
    const nomes = (l) => l.map((k) => cortar(k.autor.nome, 16)).join(', ');
    c += `<text x="${W / 2}" y="${y + 20}" font-size="26" font-weight="700" fill="#ffd21f" text-anchor="middle" letter-spacing="2">CARTÕES</text>`;
    let yy = y + 66;
    if (ams.length) { c += `<rect x="150" y="${yy - 30}" width="22" height="32" rx="4" fill="#ffd21f"/><text x="190" y="${yy - 2}" font-size="30" fill="#fff">${esc(cortar(nomes(ams), 46))}</text>`; yy += 52; }
    if (vms.length) { c += `<rect x="150" y="${yy - 30}" width="22" height="32" rx="4" fill="#dc2626"/><text x="190" y="${yy - 2}" font-size="30" fill="#fff">${esc(cortar(nomes(vms), 46))}</text>`; }
  }
  return moldura('RESULTADO', 'Fim de jogo', c);
}

function escalacao({ partida, casa, visitante, elencos, confirmados, temporada }) {
  const meta = `${temporada ? temporada.nome + ' · ' : ''}${fmtData(partida.data)} às ${partida.horario} · ${cortar(partida.local, 36)}`;
  let c = `<text x="${W / 2}" y="215" font-size="28" fill="#fff" opacity=".85" text-anchor="middle">${esc(meta)}</text>`;
  c += brasao(250, 245, 150, casa, 1) + brasao(W - 250, 245, 150, visitante, 2);
  c += `<text x="${W / 2}" y="345" font-size="80" font-weight="800" fill="#ffd21f" text-anchor="middle">VS</text>`;
  [[casa, elencos.casa, 60, 1], [visitante, elencos.visitante, W / 2 + 30, 2]].forEach(([time, lista, x0]) => {
    const larg = W / 2 - 90; const cor = corSegura(time.cor); const t = textoSobre(cor);
    c += `<rect x="${x0}" y="450" width="${larg}" height="72" rx="14" fill="${cor}"/>`;
    c += `<text x="${x0 + larg / 2}" y="499" font-size="38" font-weight="800" fill="${t}" text-anchor="middle">${esc(cortar(time.nome.toUpperCase(), 18))}</text>`;
    const mostra = lista.slice(0, 13);
    mostra.forEach((j, i) => {
      const y = 580 + i * 58;
      c += `<text x="${x0 + 18}" y="${y}" font-size="30" font-weight="800" fill="#ffd21f">${j.numero_camisa === null || j.numero_camisa === undefined ? '' : esc(j.numero_camisa)}</text>`;
      c += `<text x="${x0 + 84}" y="${y}" font-size="34" fill="#fff">${esc(cortar(j.nome, 19))}</text>`;
      c += `<line x1="${x0}" y1="${y + 18}" x2="${x0 + larg}" y2="${y + 18}" stroke="#fff" stroke-opacity=".12"/>`;
    });
    if (!lista.length) c += `<text x="${x0 + larg / 2}" y="600" font-size="30" fill="#fff" opacity=".55" text-anchor="middle">Ninguém confirmado ainda</text>`;
    if (lista.length > 13) c += `<text x="${x0 + 18}" y="${580 + 13 * 58}" font-size="28" fill="#fff" opacity=".7">+ ${lista.length - 13} jogadores</text>`;
  });
  c += `<text x="${W / 2}" y="${H - 105}" font-size="28" fill="#fff" opacity=".8" text-anchor="middle">${confirmados ? 'Jogadores confirmados' : 'Elenco (presenças ainda não confirmadas)'}</text>`;
  return moldura('ESCALAÇÃO', confirmados ? 'Confirmados' : 'Elenco', c);
}

module.exports = { resultado, escalacao };
