// Ponto de entrada serverless da Vercel: todas as rotas passam por aqui (ver vercel.json).
const { app, preparar } = require('../backend/app');

let pronto = null; // o banco é preparado uma vez por instância

module.exports = async (req, res) => {
  try {
    pronto = pronto || preparar();
    await pronto;
  } catch (e) {
    pronto = null; // tenta de novo na próxima requisição
    console.error('Falha ao preparar o sistema:', e);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.end('Não foi possível conectar ao banco de dados. Verifique as variáveis de ambiente (DB_*, JWT_SECRET).');
  }
  return app(req, res);
};
