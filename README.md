# Arena da Fé
**Unidos pela fé. Movidos pelo futebol.**

Sistema web para gerenciar o racha semanal da comunidade: jogadores, equipes fixas, partidas, presenças,
gols/assistências, cartões, melhor em campo, classificação, avisos e notificações.

**Stack:** Node.js · Express · Sequelize · EJS · bcrypt (bcryptjs) · JWT em cookie httpOnly · SQLite (padrão) ou MySQL.

---

## 1. Instalação e execução local

Requisitos: **Node.js 18+** (testado com 22).

```bash
cd ARENA-DA-FE
npm install
npm start
```

Abra **http://localhost:3000**.

Na primeira execução o sistema cria sozinho:
- o banco `database/arena_da_fe.sqlite` (dentro do projeto — nenhum servidor de banco é necessário);
- as tabelas (`usuarios`, `jogadores`, `times`, `partidas`, `presencas`, `gols`, `assistencias`, `cartoes`, `notificacoes`, `comunicados`);
- o administrador inicial e as equipes **Time Vermelho** e **Time Azul**.

### Primeiro acesso (administrador)
Se você não definir `ADMIN_PASSWORD` no `.env` (ou usar uma senha fraca como `admin123`), o sistema **gera uma senha aleatória** e a mostra **uma única vez no console** ao iniciar. O e-mail padrão é `admin@arenadafe.com` (mude com `ADMIN_EMAIL`). No primeiro login o sistema exige a troca da senha.
> Nenhum jogador, partida ou valor fictício é cadastrado: os dados são todos seus.

## 2. Configuração (`.env`)

| Variável | Descrição |
|---|---|
| `PORT` | Porta do servidor (padrão 3000) |
| `JWT_SECRET` | Segredo dos logins. Se vazio/fraco, o sistema gera um aleatório e guarda em `database/.segredo-jwt` |
| `FORCE_HTTPS` | `true` atrás de proxy HTTPS: redireciona http→https e ativa HSTS |
| `BACKUP_DIR` `BACKUP_MANTER` `BACKUP_INTERVALO_HORAS` | Backups automáticos do SQLite (padrão: pasta `backups`, últimos 14, a cada 24 h) |
| `SMTP_HOST` `SMTP_PORT` `SMTP_SECURE` `SMTP_USER` `SMTP_PASSWORD` `SMTP_FROM` | E-mail opcional para "Esqueci minha senha" |
| `DB_DIALECT` | `sqlite` (padrão) ou `mysql` |
| `SQLITE_PATH` | Caminho do arquivo SQLite (padrão `database/arena_da_fe.sqlite`) |
| `DB_HOST` `DB_PORT` `DB_NAME` `DB_USER` `DB_PASSWORD` | Usados apenas com MySQL |
| `ADMIN_NOME` `ADMIN_EMAIL` `ADMIN_PASSWORD` | Administrador criado na primeira execução (senha vazia/fraca = gerada e troca obrigatória) |

### Usando MySQL (opcional)
1. Crie o banco: `mysql -u root -p < database/schema.sql` (ou deixe o sistema criar as tabelas; basta o banco `arena_da_fe` existir).
2. No `.env`: `DB_DIALECT=mysql` e preencha `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`.
3. `npm start`.

## 3. Como usar (roteiro rápido)
1. **Equipes** → já existem Vermelho e Azul; edite cor/escudo e defina os **dois capitães** depois de cadastrar jogadores.
2. **Cadastro dos jogadores:** cada jogador cria a própria conta em **Criar conta** (tela de login). O administrador recebe um aviso no **sino** (canto superior direito, atualiza sozinho) e pode aprovar ou recusar ali mesmo, ou em **Usuários → Cadastros aguardando aprovação** e clica em **Criar ficha**, preenchendo nome, posição, camisa, **valor de mercado** (ex.: `100.000.000,00`) e equipe. O admin também pode cadastrar jogadores sem conta em **Jogadores → Novo jogador**.
3. **Partidas → Agendar** → data, horário, local e equipes. Os jogadores confirmam/recusam presença pelo painel.
4. Na partida: registre **gols/assistências** (o placar sobe sozinho; marque **Gol contra** quando for o caso), **cartões** amarelos/vermelhos e o **melhor em campo**; depois marque como **Finalizada** — só partidas finalizadas entram na classificação e nas estatísticas.
   Use **Imagem da escalação** / **Imagem do resultado** para gerar uma imagem pronta e compartilhar no WhatsApp (ou baixar o PNG).
5. **Avisos** → publique comunicados (partida, alteração de horário, importante…). Todos recebem no **sino**.

### Temporadas
O racha funciona por **temporadas** (ex.: 7 partidas cada):
1. A temporada ativa tem um número de partidas (padrão 7). O sistema bloqueia agendar mais partidas do que o previsto e avisa quando todas forem finalizadas.
2. Ao terminar, vá em **Temporadas → Nova temporada**: informe o nome, o nº de partidas e as **duas novas equipes**. A temporada anterior é encerrada automaticamente.
3. Abra cada equipe nova e use **Adicionar jogadores ao elenco** para montar os times.
4. Classificação, artilharia, estatísticas, equipes e partidas têm um **seletor de temporada**; a artilharia também tem a opção **Todas (geral)**. O histórico das temporadas anteriores é preservado, mesmo com os jogadores trocando de time.
5. Bancos já existentes são migrados automaticamente: tudo que já foi lançado vira a **Temporada 1**.

## 4. Perfis de acesso
- **Administrador:** tudo (jogadores, usuários, equipes, partidas, presenças, resultados, gols, avisos).
- **Jogador:** painel, seu perfil, sua equipe, confirmar/recusar presença, calendário, artilharia, estatísticas, classificação, e comunicados.

## 5. Estrutura
```
ARENA-DA-FE/
├─ backend/  (config, controllers, middleware, models, routes, services, app.js)
├─ frontend/ (views EJS, public/css, public/js, public/images, public/uploads)
├─ database/ (schema.sql + arquivo SQLite gerado em execução)
├─ .env  ·  package.json  ·  README.md
```

## 6. Publicação online (ex.: Render)
1. Suba o projeto para um repositório no GitHub (o `.gitignore` já exclui `.env`, banco e uploads).
2. No Render: **New → Web Service**, Build `npm install`, Start `npm start`.
3. Variáveis: `NODE_ENV=production`, `JWT_SECRET=<texto longo e aleatório>`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
4. **Persistência — importante:** o disco do plano gratuito do Render é apagado a cada deploy/reinício. Para não perder dados:
   - use um **Disco Persistente** (plano pago) e aponte `SQLITE_PATH=/var/data/arena_da_fe.sqlite` (as fotos enviadas ficam em `frontend/public/uploads`, que também é apagada sem disco); **ou**
   - use um **MySQL externo** (`DB_DIALECT=mysql` + credenciais do provedor).
5. Em produção, o cookie de login é marcado como `secure` (o site deve usar HTTPS, o que o Render já fornece).

## 7. Segurança implementada
Senhas com bcrypt (bcryptjs, sem compilação nativa) · login por JWT em cookie `httpOnly` + `SameSite=Lax` · rotas administrativas protegidas por perfil · validação de todos os formulários · e-mails únicos · limite de tentativas de login · upload restrito a JPG/PNG/WebP até 2 MB · variáveis de ambiente para segredos · integridade referencial (chaves estrangeiras, índices únicos).

## 8. Limitações conhecidas (transparência)
- O código foi escrito e checado sintaticamente, mas **não foi executado com `npm install` no ambiente de criação** (sem acesso à internet). Se algo falhar ao iniciar, envie a mensagem de erro do terminal.
- Gráfico do painel usa Chart.js por CDN (precisa de internet no navegador; sem ela o gráfico simplesmente não aparece).
- Não há recuperação de senha por e-mail: o administrador redefine senhas em **Usuários**.
- Gol contra e jogos com mais de dois times ainda não são suportados.
- Fotos ficam em disco local (ver item 6).

## 5. Segurança, senhas e backup
- **Proteção CSRF** em todos os formulários, cabeçalhos de segurança (CSP, HSTS em HTTPS), cookies `httpOnly`/`SameSite` e `secure` em HTTPS.
- **Sessões** deixam de valer quando a senha muda.
- **Esqueci minha senha:** na tela de login. Sem e-mail configurado, o pedido chega no **sino** do administrador, que gera um link de uso único (24 h) em *Usuários* e envia à pessoa (há botão de WhatsApp). Com `SMTP_*` configurado, o link (1 h) é enviado por e-mail.
- **Notificações:** o sino avisa novas partidas, alterações, resultados, comunicados, aprovação da conta e **lembrete de presença** (jogo hoje/amanhã para quem ainda não respondeu). O administrador também vê os cadastros pendentes e os pedidos de nova senha.
- **Backup:** automático para SQLite (pasta `backups/`). Em *Usuários → Backup* dá para baixar uma cópia. Guarde cópias fora do servidor. No MySQL use `mysqldump`.
- **HTTPS:** publique atrás de um proxy com certificado (Nginx, Caddy, Render, Railway…) e defina `FORCE_HTTPS=true`.

## 6. Testes
`npm test` roda a suíte automática (banco temporário): CSRF, senha temporária, cadastro/aprovação, notificações, recuperação de senha, gols/gol contra/cartões/melhor em campo, imagens e backup.

## 7. Hospedar no Render
O projeto já vem com o arquivo `render.yaml`.

1. Suba a pasta do projeto para um repositório no GitHub (o `.gitignore` já deixa de fora `.env`, banco, backups e fotos).
2. No Render: **New > Blueprint**, escolha o repositório e confirme.
3. Quando pedir, preencha **ADMIN_EMAIL** e **ADMIN_PASSWORD** (8+ caracteres, que não seja comum). Com isso o administrador é criado já com a sua senha.
4. Aguarde o deploy e abra o endereço `https://arena-da-fe.onrender.com` (ou o nome que o Render der ao serviço).

**Importante sobre o disco:** o SQLite é um arquivo. O `render.yaml` usa um **disco persistente** (`/var/data`) para o banco, as fotos e os backups. Disco persistente só existe em plano pago (starter ou superior). No plano gratuito tudo é apagado a cada deploy ou reinício, e o sistema volta ao zero.

**Alternativa com MySQL gerenciado:** o Render não oferece MySQL. Se preferir não usar disco, contrate um MySQL externo, remova o bloco `disk` e as variáveis `SQLITE_PATH`/`BACKUP_DIR`, e defina `DB_DIALECT=mysql`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`. As fotos ainda precisariam de disco (`UPLOAD_DIR`).

**Depois do deploy**
- Baixe um backup de vez em quando em *Usuários > Backup* e guarde fora do Render.
- A rota `/saude` é a verificação de saúde usada pelo Render.
- Se quiser e-mail no "Esqueci minha senha", acrescente as variáveis `SMTP_*`.

## 8. Hospedar na Vercel
A Vercel executa o sistema como **função serverless**: não existe disco permanente. Por isso, lá:
- o banco precisa ser um **MySQL externo** (o SQLite não funciona);
- as **fotos** dos jogadores ficam guardadas **no próprio banco** (automático);
- não há backup nem lembrete automático dentro do sistema: use o **backup do provedor do MySQL**, e o lembrete de presença roda em um **cron diário** da Vercel (8h em Fortaleza).

Se você tem opção, o **Render com disco persistente (seção 7)** é mais simples e não exige banco externo.

**Passo a passo**
1. Crie um MySQL gerenciado. Opções com plano gratuito ou barato: **TiDB Cloud** (compatível com MySQL), **Aiven**, **Railway**. Anote host, porta, banco, usuário e senha. Quase todos exigem SSL.
2. Suba o projeto para o GitHub e, na Vercel, **Add New > Project** e escolha o repositório (sem alterar o *build*; o `vercel.json` já configura tudo).
3. Em **Settings > Environment Variables**, crie:

| Variável | Valor |
|---|---|
| `JWT_SECRET` | texto aleatório com 32+ caracteres |
| `DB_DIALECT` | `mysql` |
| `DB_HOST` `DB_PORT` `DB_NAME` `DB_USER` `DB_PASSWORD` | dados do seu MySQL |
| `DB_SSL` | `true` (se o provedor exigir) |
| `ADMIN_EMAIL` `ADMIN_PASSWORD` | e-mail e senha do administrador (8+ caracteres, não comum) |
| `CRON_SECRET` | texto aleatório (protege o cron de lembretes) |

4. Faça o **Deploy**. Na primeira visita o sistema cria as tabelas e o administrador sozinho (a primeira abertura pode demorar alguns segundos).
5. Escolha uma **região da função perto do banco** em *Settings > Functions*, para o site ficar mais rápido.

**Limites a conhecer**
- Funções têm tempo máximo de 30 s por requisição (configurado) e "dormem" quando ninguém usa: a primeira abertura depois de um tempo parado é mais lenta.
- O plano Hobby da Vercel só permite cron **uma vez por dia** (já configurado). O sino mostra os lembretes quando o cron roda.
- Em *Usuários > Backup* o download automático vale só para SQLite; no MySQL use o backup do provedor ou `mysqldump`.

Deploy Vercel

Deploy Vercel
