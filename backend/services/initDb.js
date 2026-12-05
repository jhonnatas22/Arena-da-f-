require('../config/env');
const { sequelize } = require('../models');
const seed = require('./seed');
const migrar = require('./migrate');

(async () => {
  await sequelize.sync();
  await migrar();
  await seed();
  console.log('Banco de dados pronto.');
  await sequelize.close();
})().catch((e) => { console.error(e); process.exit(1); });
