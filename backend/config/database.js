require('./env');
const path = require('path');
const fs = require('fs');
const { Sequelize } = require('sequelize');

const dialect = (process.env.DB_DIALECT || 'sqlite').toLowerCase();
let sequelize;

if (dialect === 'mysql') {
  sequelize = new Sequelize(process.env.DB_NAME, process.env.DB_USER, process.env.DB_PASSWORD || '', {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    dialect: 'mysql',
    // require estático: o empacotador da Vercel só inclui o driver se ele for referenciado assim
    dialectModule: require('mysql2'),
    timezone: '-03:00',
    logging: false,
    // Provedores gerenciados (TiDB, Aiven, Railway...) costumam exigir SSL: DB_SSL=true
    dialectOptions: ['1', 'true', 'sim'].includes(String(process.env.DB_SSL || '').toLowerCase())
      ? { ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' } }
      : {},
    // serverless abre várias instâncias: poucas conexões por instância
    pool: { max: process.env.VERCEL ? 2 : 5, min: 0, idle: 10000, acquire: 20000 },
    define: { underscored: true, timestamps: true }
  });
} else {
  const storage = process.env.SQLITE_PATH
    ? path.resolve(process.env.SQLITE_PATH)
    : path.join(__dirname, '..', '..', 'database', 'arena_da_fe.sqlite');
  fs.mkdirSync(path.dirname(storage), { recursive: true });
  sequelize = new Sequelize({
    dialect: 'sqlite',
    storage,
    logging: false,
    define: { underscored: true, timestamps: true }
  });
}

module.exports = sequelize;
