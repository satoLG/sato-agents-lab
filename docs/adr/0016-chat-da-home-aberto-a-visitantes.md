# 0016. Chat da home aberto a visitantes, sem senha

- Status: Aceito
- Data: 2026-11-30
- Complementa: [0010](0010-login-do-site-protege-dashboard-e-kanbagent.md) (o login continua
  protegendo dashboard e kanbagent; só o chat da home deixa de exigir senha)

## Contexto
A home (`/`) já era pública, mas o chat com o Sato Agent pedia a senha do site antes da primeira
mensagem. O Sato quer que qualquer visitante converse direto. O mesmo login libera dashboard e
kanbagent, e o histórico de conversas era um só (o do Sato), então simplesmente aceitar quem não
entrou exporia as conversas dele e daria acesso ao resto do site.

## Decisão
- **Visitante anônimo**: quem abre a home sem login recebe, ao consultar
  `/api/lab/hermes-chat/session`, uma identidade aleatória na sessão Flask (`web_chat_visitor`) e um
  token CSRF. Essa identidade só vale para o chat; `auth.authorized()` continua sendo só o login do
  Sato, então dashboard e kanbagent seguem fechados.
- **Conversas por dono**: `conversations.owner` (`sato` para o Sato e para tudo que já existia;
  `v:<id>` para visitantes). Lista, histórico, stream, mensagem e resultado de imitação só devolvem o
  que é do dono da sessão. Visitante não escreve em conversa alheia nem na conversa legada.
- **Limite por IP**: visitantes têm até 30 mensagens por hora por IP, contadas no banco
  (`jobs.client`, hash do IP com o segredo da sessão, nunca o IP cru), para valer entre processos e
  não ser burlado trocando de cookie. O Sato logado não tem limite. Atrás do túnel Cloudflare o
  socket vem de loopback; só nesse caso `CF-Connecting-IP` é usado.
- A fila global (máx. 30 mensagens esperando) continua valendo para todos.

## Consequências
- O chat continua sem ferramentas e com o contexto público do `sato_agent`; abrir para visitantes não
  muda o que o modelo pode ver.
- Visitante que limpa os cookies perde o histórico dele (não há conta).
- Migração aditiva (colunas novas com default); código antigo continua lendo o banco.
