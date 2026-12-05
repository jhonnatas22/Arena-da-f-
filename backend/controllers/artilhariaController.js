const { classificacao, estatisticasJogadores } = require('../services/stats');
const { contexto, progresso } = require('../services/temporadas');

exports.artilharia = async (req, res) => {
  const ctx = await contexto(req, true);
  const selId = ctx.todas || !ctx.selecionada ? null : ctx.selecionada.id;
  let stats = await estatisticasJogadores(selId);
  if (selId) {
    // em uma temporada específica, só quem participou ou está nas equipes dela
    stats = stats.filter((s) => s.jogos || s.gols || s.assistencias || (s.jogador.time && s.jogador.time.temporada_id === selId));
  }
  const porNome = (a, b) => a.jogador.nome.localeCompare(b.jogador.nome);
  const artilheiros = stats.filter((s) => s.gols > 0).sort((a, b) => b.gols - a.gols || b.assistencias - a.assistencias || porNome(a, b));
  const garcons = stats.filter((s) => s.assistencias > 0).sort((a, b) => b.assistencias - a.assistencias || b.gols - a.gols || porNome(a, b));
  const geral = stats.filter((s) => s.jogador.ativo || s.jogos || s.gols || s.assistencias).sort((a, b) => b.aproveitamento - a.aproveitamento || b.jogos - a.jogos || porNome(a, b));
  const craques = stats.filter((s) => s.mvps > 0).sort((a, b) => b.mvps - a.mvps || b.gols - a.gols || porNome(a, b));
  const disciplina = stats.filter((s) => s.amarelos || s.vermelhos).sort((a, b) => b.vermelhos - a.vermelhos || b.amarelos - a.amarelos || porNome(a, b));
  res.render('artilharia', { title: 'Artilharia e estatísticas', pagina: 'artilharia', artilheiros, garcons, craques, disciplina, geral, ...ctx });
};

exports.classificacao = async (req, res) => {
  const ctx = await contexto(req, false);
  const tabela = await classificacao(ctx.selecionada ? ctx.selecionada.id : null);
  const prog = await progresso(ctx.selecionada);
  res.render('classificacao', { title: 'Classificação', pagina: 'classificacao', tabela, prog, ...ctx });
};
