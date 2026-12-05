const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const POSICOES = ['Goleiro', 'Zagueiro', 'Lateral', 'Volante', 'Meia', 'Atacante'];

const Usuario = sequelize.define('Usuario', {
  nome: { type: DataTypes.STRING(120), allowNull: false, validate: { notEmpty: true } },
  email: { type: DataTypes.STRING(160), allowNull: false, unique: true, validate: { isEmail: true } },
  senha_hash: { type: DataTypes.STRING(100), allowNull: false },
  perfil: { type: DataTypes.ENUM('admin', 'jogador'), allowNull: false, defaultValue: 'jogador' },
  ativo: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  aprovado: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true }, // false = cadastro aguardando aprovação do administrador
  deve_trocar_senha: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  reset_solicitado_em: { type: DataTypes.DATE, allowNull: true }, // pedido de "esqueci minha senha"
  reset_token_hash: { type: DataTypes.STRING(64), allowNull: true },
  reset_expira: { type: DataTypes.DATE, allowNull: true }
}, { tableName: 'usuarios' });

const Temporada = sequelize.define('Temporada', {
  nome: { type: DataTypes.STRING(80), allowNull: false, unique: true, validate: { notEmpty: true } },
  total_partidas: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 7, validate: { min: 1, max: 100 } },
  status: { type: DataTypes.ENUM('ativa', 'encerrada'), allowNull: false, defaultValue: 'ativa' },
  data_encerramento: { type: DataTypes.DATEONLY, allowNull: true }
}, { tableName: 'temporadas' });

const Time = sequelize.define('Time', {
  nome: { type: DataTypes.STRING(80), allowNull: false, unique: true, validate: { notEmpty: true } },
  cor: { type: DataTypes.STRING(9), allowNull: false, defaultValue: '#dc2626' },
  escudo: { type: DataTypes.STRING(16), allowNull: false, defaultValue: '⚽' },
  capitao_id: { type: DataTypes.INTEGER, allowNull: true }, // sem FK física para evitar dependência circular
  capitao2_id: { type: DataTypes.INTEGER, allowNull: true }
}, { tableName: 'times' });

const Jogador = sequelize.define('Jogador', {
  nome: { type: DataTypes.STRING(120), allowNull: false, validate: { notEmpty: true } },
  telefone: { type: DataTypes.STRING(20), allowNull: true },
  foto: { type: DataTypes.STRING(255), allowNull: true },
  posicao: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'Meia', validate: { isIn: [POSICOES] } },
  numero_camisa: { type: DataTypes.INTEGER, allowNull: true, validate: { min: 0, max: 99 } },
  valor_mercado: { type: DataTypes.DECIMAL(14, 2), allowNull: true, validate: { min: 0 } },
  ativo: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true }
}, {
  tableName: 'jogadores',
  indexes: [
    { unique: true, name: 'uq_jogador_time_camisa', fields: ['time_id', 'numero_camisa'] },
    { name: 'idx_jogador_nome', fields: ['nome'] }
  ]
});

const Partida = sequelize.define('Partida', {
  data: { type: DataTypes.DATEONLY, allowNull: false },
  horario: { type: DataTypes.STRING(5), allowNull: false },
  local: { type: DataTypes.STRING(160), allowNull: false },
  gols_casa: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0 } },
  gols_visitante: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0 } },
  status: { type: DataTypes.ENUM('agendada', 'finalizada', 'cancelada'), allowNull: false, defaultValue: 'agendada' },
  observacoes: { type: DataTypes.STRING(255), allowNull: true },
  mvp_id: { type: DataTypes.INTEGER, allowNull: true } // melhor em campo (sem FK física)
}, { tableName: 'partidas', indexes: [{ name: 'idx_partida_data', fields: ['data'] }] });

const Presenca = sequelize.define('Presenca', {
  status: { type: DataTypes.ENUM('pendente', 'confirmado', 'recusado'), allowNull: false, defaultValue: 'pendente' },
  time_id: { type: DataTypes.INTEGER, allowNull: true } // equipe do jogador nesta partida (preserva o histórico entre temporadas)
}, { tableName: 'presencas', indexes: [{ unique: true, name: 'uq_presenca', fields: ['partida_id', 'jogador_id'] }] });

const Gol = sequelize.define('Gol', {
  minuto: { type: DataTypes.INTEGER, allowNull: true, validate: { min: 0, max: 200 } },
  // gol contra: jogador_id é quem fez o gol contra; time_id é a equipe que recebe o gol (a adversária)
  contra: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }
}, { tableName: 'gols' });

// Fotos guardadas no banco (hospedagens sem disco permanente, como a Vercel)
const Foto = sequelize.define('Foto', {
  nome: { type: DataTypes.STRING(80), allowNull: false, unique: true },
  mime: { type: DataTypes.STRING(40), allowNull: false },
  dados: { type: DataTypes.BLOB('long'), allowNull: false }
}, { tableName: 'fotos' });

const Cartao = sequelize.define('Cartao', {
  tipo: { type: DataTypes.ENUM('amarelo', 'vermelho'), allowNull: false },
  minuto: { type: DataTypes.INTEGER, allowNull: true, validate: { min: 0, max: 200 } }
}, { tableName: 'cartoes' });

const Notificacao = sequelize.define('Notificacao', {
  tipo: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'aviso' },
  titulo: { type: DataTypes.STRING(160), allowNull: false },
  mensagem: { type: DataTypes.STRING(255), allowNull: true },
  link: { type: DataTypes.STRING(255), allowNull: true },
  chave: { type: DataTypes.STRING(80), allowNull: true }, // evita avisos repetidos (ex.: lembrete da mesma partida)
  lida: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }
}, { tableName: 'notificacoes', indexes: [{ name: 'idx_notif_usuario', fields: ['usuario_id', 'lida'] }, { unique: true, name: 'uq_notif_chave', fields: ['usuario_id', 'chave'] }] });

const Assistencia = sequelize.define('Assistencia', {}, { tableName: 'assistencias' });

const Comunicado = sequelize.define('Comunicado', {
  titulo: { type: DataTypes.STRING(160), allowNull: false, validate: { notEmpty: true } },
  mensagem: { type: DataTypes.TEXT, allowNull: false, validate: { notEmpty: true } },
  tipo: { type: DataTypes.ENUM('aviso', 'partida', 'horario', 'importante'), allowNull: false, defaultValue: 'aviso' }
}, { tableName: 'comunicados' });

const fk = (name, allowNull = false) => ({ name, allowNull });

// Usuário <-> Jogador
Usuario.hasOne(Jogador, { foreignKey: fk('usuario_id', true), as: 'jogador', onDelete: 'SET NULL' });
Jogador.belongsTo(Usuario, { foreignKey: fk('usuario_id', true), as: 'usuario' });

// Temporadas
Temporada.hasMany(Time, { foreignKey: fk('temporada_id', true), as: 'times', onDelete: 'RESTRICT' });
Time.belongsTo(Temporada, { foreignKey: fk('temporada_id', true), as: 'temporada' });
Temporada.hasMany(Partida, { foreignKey: fk('temporada_id', true), as: 'partidas', onDelete: 'RESTRICT' });
Partida.belongsTo(Temporada, { foreignKey: fk('temporada_id', true), as: 'temporada' });

// Time <-> Jogador
Time.hasMany(Jogador, { foreignKey: fk('time_id', true), as: 'jogadores', onDelete: 'SET NULL' });
Jogador.belongsTo(Time, { foreignKey: fk('time_id', true), as: 'time' });
Time.belongsTo(Jogador, { foreignKey: 'capitao_id', as: 'capitao', constraints: false });
Time.belongsTo(Jogador, { foreignKey: 'capitao2_id', as: 'capitao2', constraints: false });

// Partidas
Partida.belongsTo(Time, { foreignKey: fk('time_casa_id'), as: 'casa', onDelete: 'RESTRICT' });
Partida.belongsTo(Time, { foreignKey: fk('time_visitante_id'), as: 'visitante', onDelete: 'RESTRICT' });

// Presenças
Partida.hasMany(Presenca, { foreignKey: fk('partida_id'), as: 'presencas', onDelete: 'CASCADE' });
Presenca.belongsTo(Partida, { foreignKey: fk('partida_id'), as: 'partida' });
Jogador.hasMany(Presenca, { foreignKey: fk('jogador_id'), as: 'presencas', onDelete: 'CASCADE' });
Presenca.belongsTo(Jogador, { foreignKey: fk('jogador_id'), as: 'jogador' });

// Gols
Partida.hasMany(Gol, { foreignKey: fk('partida_id'), as: 'gols', onDelete: 'CASCADE' });
Gol.belongsTo(Partida, { foreignKey: fk('partida_id'), as: 'partida' });
Jogador.hasMany(Gol, { foreignKey: fk('jogador_id'), as: 'gols', onDelete: 'RESTRICT' });
Gol.belongsTo(Jogador, { foreignKey: fk('jogador_id'), as: 'autor' });
Gol.belongsTo(Time, { foreignKey: fk('time_id'), as: 'time', onDelete: 'RESTRICT' });

// Assistências
Gol.hasOne(Assistencia, { foreignKey: fk('gol_id'), as: 'assistencia', onDelete: 'CASCADE' });
Assistencia.belongsTo(Gol, { foreignKey: fk('gol_id'), as: 'gol' });
Partida.hasMany(Assistencia, { foreignKey: fk('partida_id'), as: 'assistencias', onDelete: 'CASCADE' });
Jogador.hasMany(Assistencia, { foreignKey: fk('jogador_id'), as: 'assistencias', onDelete: 'RESTRICT' });
Assistencia.belongsTo(Jogador, { foreignKey: fk('jogador_id'), as: 'autor' });

// Cartões
Partida.hasMany(Cartao, { foreignKey: fk('partida_id'), as: 'cartoes', onDelete: 'CASCADE' });
Cartao.belongsTo(Partida, { foreignKey: fk('partida_id'), as: 'partida' });
Jogador.hasMany(Cartao, { foreignKey: fk('jogador_id'), as: 'cartoes', onDelete: 'RESTRICT' });
Cartao.belongsTo(Jogador, { foreignKey: fk('jogador_id'), as: 'autor' });
Cartao.belongsTo(Time, { foreignKey: fk('time_id'), as: 'time', onDelete: 'RESTRICT' });

// Melhor em campo
Partida.belongsTo(Jogador, { foreignKey: 'mvp_id', as: 'mvp', constraints: false });

// Notificações
Usuario.hasMany(Notificacao, { foreignKey: fk('usuario_id'), as: 'notificacoes', onDelete: 'CASCADE' });
Notificacao.belongsTo(Usuario, { foreignKey: fk('usuario_id'), as: 'usuario' });

// Comunicados
Usuario.hasMany(Comunicado, { foreignKey: fk('autor_id', true), as: 'comunicados', onDelete: 'SET NULL' });
Comunicado.belongsTo(Usuario, { foreignKey: fk('autor_id', true), as: 'autor' });

module.exports = {
  sequelize, POSICOES,
  Usuario, Temporada, Time, Jogador, Partida, Presenca, Gol, Assistencia, Cartao, Notificacao, Foto, Comunicado
};
