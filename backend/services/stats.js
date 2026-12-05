const { Time, Jogador, Partida, Presenca, Gol, Assistencia, Cartao } = require('../models');

const pct = (pontos, jogos) => (jogos ? Math.round((pontos / (jogos * 3)) * 1000) / 10 : 0);

// temporadaId = null -> todas as temporadas
async function classificacao(temporadaId) {
  const filtro = temporadaId ? { temporada_id: temporadaId } : {};
  const times = await Time.findAll({ where: filtro, order: [['nome', 'ASC']] });
  const partidas = await Partida.findAll({ where: { status: 'finalizada', ...filtro } });
  const mapa = new Map(times.map((t) => [t.id, {
    time: t, jogos: 0, vitorias: 0, empates: 0, derrotas: 0, gp: 0, gc: 0, saldo: 0, pontos: 0, aproveitamento: 0
  }]));

  for (const p of partidas) {
    const casa = mapa.get(p.time_casa_id);
    const vis = mapa.get(p.time_visitante_id);
    if (!casa || !vis) continue;
    casa.jogos++; vis.jogos++;
    casa.gp += p.gols_casa; casa.gc += p.gols_visitante;
    vis.gp += p.gols_visitante; vis.gc += p.gols_casa;
    if (p.gols_casa > p.gols_visitante) { casa.vitorias++; casa.pontos += 3; vis.derrotas++; }
    else if (p.gols_casa < p.gols_visitante) { vis.vitorias++; vis.pontos += 3; casa.derrotas++; }
    else { casa.empates++; vis.empates++; casa.pontos++; vis.pontos++; }
  }

  const tabela = [...mapa.values()];
  tabela.forEach((l) => {
    l.saldo = l.gp - l.gc; l.aproveitamento = pct(l.pontos, l.jogos);
    l.mediaGp = l.jogos ? l.gp / l.jogos : 0; l.mediaGc = l.jogos ? l.gc / l.jogos : 0;
  });
  tabela.sort((a, b) => b.pontos - a.pontos || b.saldo - a.saldo || b.gp - a.gp || a.time.nome.localeCompare(b.time.nome));
  tabela.forEach((l, i) => { l.posicao = i + 1; });
  return tabela;
}

// temporadaId = null -> estatísticas gerais (todas as temporadas)
async function estatisticasJogadores(temporadaId) {
  const filtro = temporadaId ? { temporada_id: temporadaId } : {};
  const jogadores = await Jogador.findAll({ include: [{ model: Time, as: 'time' }], order: [['nome', 'ASC']] });
  const partidasTodas = await Partida.findAll({ where: filtro });
  const idsPartidas = new Set(partidasTodas.map((p) => p.id));
  const finalizadas = new Map(partidasTodas.filter((p) => p.status === 'finalizada').map((p) => [p.id, p]));
  const gols = (await Gol.findAll({ raw: true })).filter((g) => idsPartidas.has(g.partida_id));
  const assists = (await Assistencia.findAll({ raw: true })).filter((a) => idsPartidas.has(a.partida_id));
  const cartoes = (await Cartao.findAll({ raw: true })).filter((c) => idsPartidas.has(c.partida_id));
  const presencas = (await Presenca.findAll({ where: { status: 'confirmado' }, raw: true })).filter((p) => finalizadas.has(p.partida_id));

  const linhas = new Map(jogadores.map((j) => [j.id, {
    jogador: j, gols: 0, golsContra: 0, assistencias: 0, amarelos: 0, vermelhos: 0, mvps: 0, jogos: 0, vitorias: 0, empates: 0, derrotas: 0, aproveitamento: 0
  }]));

  // gol contra não conta como gol do jogador (fica em `golsContra`)
  gols.forEach((g) => { const l = linhas.get(g.jogador_id); if (l) { if (g.contra) l.golsContra++; else l.gols++; } });
  cartoes.forEach((c) => { const l = linhas.get(c.jogador_id); if (l) { if (c.tipo === 'vermelho') l.vermelhos++; else l.amarelos++; } });
  partidasTodas.forEach((p) => { const l = p.mvp_id && p.status === 'finalizada' ? linhas.get(p.mvp_id) : null; if (l) l.mvps++; });
  assists.forEach((a) => { const l = linhas.get(a.jogador_id); if (l) l.assistencias++; });

  presencas.forEach((pr) => {
    const p = finalizadas.get(pr.partida_id);
    const l = linhas.get(pr.jogador_id);
    if (!p || !l) return;
    const times = [p.time_casa_id, p.time_visitante_id];
    // usa a equipe registrada na presença (histórico); se não houver, a equipe atual
    const timeId = times.includes(pr.time_id) ? pr.time_id : l.jogador.time_id;
    let meus; let deles;
    if (timeId === p.time_casa_id) { meus = p.gols_casa; deles = p.gols_visitante; }
    else if (timeId === p.time_visitante_id) { meus = p.gols_visitante; deles = p.gols_casa; }
    else return;
    l.jogos++;
    if (meus > deles) l.vitorias++; else if (meus === deles) l.empates++; else l.derrotas++;
  });

  const lista = [...linhas.values()];
  lista.forEach((l) => {
    l.aproveitamento = pct(l.vitorias * 3 + l.empates, l.jogos);
    l.mediaGols = l.jogos ? l.gols / l.jogos : null;
  });
  return lista;
}

module.exports = { classificacao, estatisticasJogadores };
