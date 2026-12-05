const { Op } = require('sequelize');
const { Time, Jogador, Partida, Presenca, Comunicado } = require('../models');
const { classificacao, estatisticasJogadores } = require('../services/stats');
const { hoje } = require('../services/util');
const { contexto, progresso } = require('../services/temporadas');

exports.index = async (req, res) => {
  const ctx = await contexto(req);
  const selId = ctx.selecionada ? ctx.selecionada.id : null;
  const prog = await progresso(ctx.ativa);
  const incluirTimes = [{ model: Time, as: 'casa' }, { model: Time, as: 'visitante' }];
  const [totalJogadores, totalTimes, proxima, ultimos, tabela, stats, comunicados] = await Promise.all([
    Jogador.count({ where: { ativo: true } }),
    Time.count({ where: selId ? { temporada_id: selId } : {} }),
    Partida.findOne({ where: { status: 'agendada', data: { [Op.gte]: hoje() } }, include: incluirTimes, order: [['data', 'ASC'], ['horario', 'ASC']] }),
    Partida.findAll({ where: { status: 'finalizada' }, include: incluirTimes, order: [['data', 'DESC'], ['horario', 'DESC']], limit: 5 }),
    classificacao(selId),
    estatisticasJogadores(selId),
    Comunicado.findAll({ order: [['createdAt', 'DESC']], limit: 3 })
  ]);

  const confirmados = proxima ? await Presenca.count({ where: { partida_id: proxima.id, status: 'confirmado' } }) : 0;

  const artilheiros = stats.filter((s) => s.gols > 0).sort((a, b) => b.gols - a.gols || a.jogador.nome.localeCompare(b.jogador.nome));

  const minhaPresenca = (proxima && req.usuario.jogador)
    ? await Presenca.findOne({ where: { partida_id: proxima.id, jogador_id: req.usuario.jogador.id } })
    : null;

  res.render('dashboard', {
    title: 'Painel', pagina: 'dashboard', temporadaAtiva: ctx.ativa, temporadaExibida: ctx.selecionada, prog,
    totalJogadores, totalTimes, proxima, confirmados, ultimos, tabela, comunicados,
    artilheiro: artilheiros[0] || null,
    topArtilheiros: artilheiros.slice(0, 5),
    minhaPresenca
  });
};
