-- Arena da Fé — script de criação do banco MySQL (opcional)
-- Use somente se DB_DIALECT=mysql. Com SQLite (padrão) as tabelas são criadas automaticamente.
-- O sistema também cria as tabelas sozinho ao iniciar (sequelize.sync); este script serve
-- para criação manual / documentação.

CREATE DATABASE IF NOT EXISTS arena_da_fe CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE arena_da_fe;

CREATE TABLE IF NOT EXISTS usuarios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  senha_hash VARCHAR(100) NOT NULL,
  perfil ENUM('admin','jogador') NOT NULL DEFAULT 'jogador',
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  aprovado TINYINT(1) NOT NULL DEFAULT 1,   -- 0 = aguardando aprovação do administrador
  deve_trocar_senha TINYINT(1) NOT NULL DEFAULT 0,
  reset_solicitado_em DATETIME NULL,
  reset_token_hash VARCHAR(64) NULL,
  reset_expira DATETIME NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS temporadas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(80) NOT NULL UNIQUE,
  total_partidas INT NOT NULL DEFAULT 7,        -- nº de partidas que compõem a temporada
  status ENUM('ativa','encerrada') NOT NULL DEFAULT 'ativa',
  data_encerramento DATE NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS times (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(80) NOT NULL UNIQUE,
  cor VARCHAR(9) NOT NULL DEFAULT '#dc2626',
  escudo VARCHAR(16) NOT NULL DEFAULT '⚽',
  capitao_id INT NULL,            -- 1º capitão: referencia jogadores.id (sem FK física: evita dependência circular)
  capitao2_id INT NULL,           -- 2º capitão
  temporada_id INT NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  CONSTRAINT fk_time_temporada FOREIGN KEY (temporada_id) REFERENCES temporadas(id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS jogadores (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(120) NOT NULL,
  telefone VARCHAR(20) NULL,
  foto VARCHAR(255) NULL,
  posicao VARCHAR(20) NOT NULL DEFAULT 'Meia',
  numero_camisa INT NULL,
  valor_mercado DECIMAL(14,2) NULL,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  usuario_id INT NULL,
  time_id INT NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  UNIQUE KEY uq_jogador_time_camisa (time_id, numero_camisa),
  KEY idx_jogador_nome (nome),
  CONSTRAINT fk_jogador_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_jogador_time FOREIGN KEY (time_id) REFERENCES times(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS partidas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  data DATE NOT NULL,
  horario VARCHAR(5) NOT NULL,
  local VARCHAR(160) NOT NULL,
  gols_casa INT NOT NULL DEFAULT 0,
  gols_visitante INT NOT NULL DEFAULT 0,
  status ENUM('agendada','finalizada','cancelada') NOT NULL DEFAULT 'agendada',
  observacoes VARCHAR(255) NULL,
  mvp_id INT NULL,                          -- melhor em campo
  time_casa_id INT NOT NULL,
  time_visitante_id INT NOT NULL,
  temporada_id INT NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  KEY idx_partida_data (data),
  CONSTRAINT fk_partida_temporada FOREIGN KEY (temporada_id) REFERENCES temporadas(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_partida_casa FOREIGN KEY (time_casa_id) REFERENCES times(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_partida_visitante FOREIGN KEY (time_visitante_id) REFERENCES times(id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS presencas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  status ENUM('pendente','confirmado','recusado') NOT NULL DEFAULT 'pendente',
  partida_id INT NOT NULL,
  jogador_id INT NOT NULL,
  time_id INT NULL,                -- equipe do jogador nesta partida (histórico entre temporadas)
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  UNIQUE KEY uq_presenca (partida_id, jogador_id),
  CONSTRAINT fk_presenca_partida FOREIGN KEY (partida_id) REFERENCES partidas(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_presenca_jogador FOREIGN KEY (jogador_id) REFERENCES jogadores(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS gols (
  id INT AUTO_INCREMENT PRIMARY KEY,
  minuto INT NULL,
  contra TINYINT(1) NOT NULL DEFAULT 0,     -- gol contra (time_id = equipe beneficiada)
  partida_id INT NOT NULL,
  jogador_id INT NOT NULL,
  time_id INT NOT NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  CONSTRAINT fk_gol_partida FOREIGN KEY (partida_id) REFERENCES partidas(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_gol_jogador FOREIGN KEY (jogador_id) REFERENCES jogadores(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_gol_time FOREIGN KEY (time_id) REFERENCES times(id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS assistencias (
  id INT AUTO_INCREMENT PRIMARY KEY,
  gol_id INT NOT NULL,
  partida_id INT NOT NULL,
  jogador_id INT NOT NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  CONSTRAINT fk_assist_gol FOREIGN KEY (gol_id) REFERENCES gols(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_assist_partida FOREIGN KEY (partida_id) REFERENCES partidas(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_assist_jogador FOREIGN KEY (jogador_id) REFERENCES jogadores(id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS comunicados (
  id INT AUTO_INCREMENT PRIMARY KEY,
  titulo VARCHAR(160) NOT NULL,
  mensagem TEXT NOT NULL,
  tipo ENUM('aviso','partida','horario','importante') NOT NULL DEFAULT 'aviso',
  autor_id INT NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  CONSTRAINT fk_comunicado_autor FOREIGN KEY (autor_id) REFERENCES usuarios(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cartoes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tipo ENUM('amarelo','vermelho') NOT NULL,
  minuto INT NULL,
  partida_id INT NOT NULL,
  jogador_id INT NOT NULL,
  time_id INT NOT NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  CONSTRAINT fk_cartao_partida FOREIGN KEY (partida_id) REFERENCES partidas(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_cartao_jogador FOREIGN KEY (jogador_id) REFERENCES jogadores(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_cartao_time FOREIGN KEY (time_id) REFERENCES times(id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notificacoes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tipo VARCHAR(20) NOT NULL DEFAULT 'aviso',
  titulo VARCHAR(160) NOT NULL,
  mensagem VARCHAR(255) NULL,
  link VARCHAR(255) NULL,
  chave VARCHAR(80) NULL,
  lida TINYINT(1) NOT NULL DEFAULT 0,
  usuario_id INT NOT NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  UNIQUE KEY uq_notif_chave (usuario_id, chave),
  KEY idx_notif_usuario (usuario_id, lida),
  CONSTRAINT fk_notif_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;
