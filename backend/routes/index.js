const express = require('express');
const { ah, exigirLogin, exigirSenhaTrocada, exigirAdmin } = require('../middleware/auth');
const { uploadFoto } = require('../middleware/upload');
const auth = require('../controllers/authController');
const dash = require('../controllers/dashboardController');
const jog = require('../controllers/jogadoresController');
const tim = require('../controllers/timesController');
const par = require('../controllers/partidasController');
const art = require('../controllers/artilhariaController');
const com = require('../controllers/comunicadosController');
const usu = require('../controllers/usuariosController');
const tem = require('../controllers/temporadasController');
const nt = require('../controllers/notificacoesController');

const r = express.Router();

// Autenticação
r.get('/login', auth.formLogin);
r.post('/login', ah(auth.login));
r.get('/cadastro', auth.formCadastro);
r.post('/cadastro', ah(auth.cadastrar));
r.post('/logout', auth.logout);
r.get('/esqueci', auth.formEsqueci);
r.post('/esqueci', ah(auth.esqueci));
r.get('/redefinir/:token', ah(auth.formRedefinir));
r.post('/redefinir/:token', ah(auth.redefinir));

// A partir daqui é necessário estar autenticado
r.use(exigirLogin);
r.use(exigirSenhaTrocada);
r.get('/', ah(dash.index));
r.get('/perfil', ah(auth.perfil));
r.post('/perfil/senha', ah(auth.alterarSenha));

// Jogadores (as rotas /novo vêm antes de /:id)
r.get('/jogadores', ah(jog.index));
r.get('/jogadores/novo', exigirAdmin, ah(jog.novo));
r.post('/jogadores', exigirAdmin, uploadFoto, ah(jog.criar));
r.get('/jogadores/:id', ah(jog.ver));
r.get('/jogadores/:id/editar', exigirAdmin, ah(jog.editar));
r.post('/jogadores/:id', exigirAdmin, uploadFoto, ah(jog.atualizar));
r.post('/jogadores/:id/excluir', exigirAdmin, ah(jog.excluir));

// Temporadas
r.get('/temporadas', ah(tem.index));
r.get('/temporadas/nova', exigirAdmin, ah(tem.nova));
r.post('/temporadas', exigirAdmin, ah(tem.criar));
r.post('/temporadas/:id/encerrar', exigirAdmin, ah(tem.encerrar));

// Equipes
r.get('/times', ah(tim.index));
r.get('/times/novo', exigirAdmin, tim.novo);
r.post('/times/transferir', exigirAdmin, ah(tim.transferir));
r.post('/times/:id/elenco', exigirAdmin, ah(tim.adicionarElenco));
r.post('/times', exigirAdmin, ah(tim.criar));
r.get('/times/:id', ah(tim.ver));
r.get('/times/:id/editar', exigirAdmin, ah(tim.editar));
r.post('/times/:id', exigirAdmin, ah(tim.atualizar));
r.post('/times/:id/excluir', exigirAdmin, ah(tim.excluir));

// Partidas
r.get('/partidas', ah(par.index));
r.get('/partidas/novo', exigirAdmin, ah(par.novo));
r.post('/partidas', exigirAdmin, ah(par.criar));
r.get('/partidas/:id', ah(par.ver));
r.get('/partidas/:id/imagem.svg', ah(par.imagem));
r.get('/partidas/:id/editar', exigirAdmin, ah(par.editar));
r.post('/partidas/:id', exigirAdmin, ah(par.atualizar));
r.post('/partidas/:id/excluir', exigirAdmin, ah(par.excluir));
r.post('/partidas/:id/presenca', ah(par.minhaPresenca));
r.post('/partidas/:id/presencas', exigirAdmin, ah(par.presencaAdmin));
r.post('/partidas/:id/resultado', exigirAdmin, ah(par.resultado));
r.post('/partidas/:id/gols', exigirAdmin, ah(par.adicionarGol));
r.post('/partidas/:id/gols/:golId/excluir', exigirAdmin, ah(par.removerGol));
r.post('/partidas/:id/cartoes', exigirAdmin, ah(par.adicionarCartao));
r.post('/partidas/:id/cartoes/:cartaoId/excluir', exigirAdmin, ah(par.removerCartao));
r.post('/partidas/:id/mvp', exigirAdmin, ah(par.definirMvp));

// Artilharia, estatísticas e classificação
r.get('/artilharia', ah(art.artilharia));
r.get('/classificacao', ah(art.classificacao));

// Notificações (sino)
r.get('/notificacoes', ah(nt.listar));
r.post('/notificacoes/lidas', ah(nt.marcarTodas));
r.post('/notificacoes/:id/lida', ah(nt.marcarLida));

// Comunicados
r.get('/comunicados', ah(com.index));
r.post('/comunicados', exigirAdmin, ah(com.criar));
r.post('/comunicados/:id/excluir', exigirAdmin, ah(com.excluir));

// Usuários
r.get('/usuarios', exigirAdmin, ah(usu.index));
r.get('/backup/baixar', exigirAdmin, ah(usu.baixarBackup));
r.post('/usuarios/:id/link-senha', exigirAdmin, ah(usu.gerarLinkSenha));
r.post('/usuarios', exigirAdmin, ah(usu.criar));
r.post('/usuarios/:id/senha', exigirAdmin, ah(usu.redefinirSenha));
r.post('/usuarios/:id/aprovar', exigirAdmin, ah(usu.aprovar));
r.post('/usuarios/:id/recusar', exigirAdmin, ah(usu.recusar));
r.post('/usuarios/:id/ativo', exigirAdmin, ah(usu.alternarAtivo));

module.exports = r;
