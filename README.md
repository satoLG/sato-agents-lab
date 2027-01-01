<img src="static/icons/site/icon-192.png" width="96" alt="O robô de capuz do Sato Agents desenhado a giz">

# Sato Agents

Interface web do **Sato Agent**, o nome do agente [Hermes](https://github.com/NousResearch/hermes-agent) do Sato neste projeto.

- **`/`: chat com o Sato Agent.** É a parte principal: um robô 3D que conversa usando o Hermes, com histórico de sessões, uma casa à beira-mar como cenário e modo de exploração. Aberto a visitantes sem senha: cada um vê só as próprias conversas, até 30 mensagens por hora por IP ([ADR 0016](docs/adr/0016-chat-da-home-aberto-a-visitantes.md)).

É a única página do site, além do perfil para buscadores (`llms.txt`, `sitemap.xml`) e dos rankings dos minigames ([ADR 0041](docs/adr/0041-site-publico-so-com-home-e-chat.md)).

O site é publicado em [satoagents.dev.br](https://satoagents.dev.br) por um Cloudflare Tunnel; fora isso, não há CDN nem serviço externo além do provedor de modelo que o próprio Hermes usa.

> Não confundir com o portfólio [leosato.dev.br](https://leosato.dev.br) ([satoLG/the_island](https://github.com/satoLG/the_island)): aquele é um site estático (Three.js, TypeScript, Vite) hospedado na Vercel, sem backend. Este aqui tem backend (Flask).

## Sato Agent (`/`)

- **Chat:** aberto a visitantes; o login do dono usa senha (veja [Senha do chat](#senha-do-chat)). Cada pergunta entra numa fila durável e é respondida por um processo Hermes isolado e já aquecido, que **não executa ferramentas**. O servidor monta o contexto de cada pergunta com a base de carreira e trechos do RAG de repositórios públicos, já sem credenciais.
- **Conversas:** várias sessões salvas, cada uma com histórico e contexto próprios. As respostas chegam por SSE com efeito de digitação. As prévias na cena são curtas e o **Ver mais** abre a mensagem completa.
- **Cena 3D (Three.js):** a home abre numa campina pintada; o robô cai do céu em peças e se ergue debaixo de um manto de tecido simulado ([`docs/robo-manto.md`](docs/robo-manto.md)), reage a toques e tem som opcional. O cenário é uma casa à beira-mar, com um mar onde se navega e se mergulha; a floresta e o laboratório estão guardados no código. O **Play** assume o controle do robô (WASD ou analógico no celular).
- **Imitações (Sato Mimic):** o modelo descreve uma coreografia usando um catálogo limitado de tools do próprio robô (visor, braços, corpo). Detalhes em [`docs/mimic-tools.md`](docs/mimic-tools.md).
- Respeita `prefers-reduced-motion`. Sem WebGL, o chat continua funcionando.

O comportamento detalhado (balões, histórico, câmera, cenários, worker e cache) está em [`docs/sato-agent.md`](docs/sato-agent.md).

## Tecnologias

| Camada | Uso |
|--------|-----|
| Backend | Python 3, Flask, PyYAML, SQLite (fila do chat e rankings), SSE |
| RAG | LanceDB e fastembed (embeddings de 384 dimensões), sincronizado com os repositórios do GitHub ([`docs/rag-sync.md`](docs/rag-sync.md)) |
| Base de carreira | JSON validado com fonte e autoria, escrito pelo Léo, fora do repo ([`docs/base-de-conhecimento.md`](docs/base-de-conhecimento.md)) |
| Front | ES modules sem framework |
| 3D e áudio | Three.js 0.180, shaders próprios (portal, grama, água), Web Audio |
| Chat | markdown-it, typewriter-effect, ícones Lucide |
| Testes | pytest, `node --test`, Playwright 1.63 (Chromium) |
| Build | esbuild, só para gerar os bundles em `static/vendor/` |
| Publicação | Cloudflare Tunnel até o app Flask (sem servidor público exposto) |

Todas as dependências de front ficam em `static/vendor/`, com as licenças ao lado. Regenere os bundles com `npm run build:three`, `build:typewriter` e `build:chat-markdown`.

## Estrutura

```
app.py                  rotas Flask
hermes_dashboard/
  auth.py               login do dono no chat: sessão, CSRF, limite de tentativas
  web_chat.py           API do chat: fila, jobs, SSE
  warm_runner.py        processo Hermes aquecido e sem tools
  chat_context.py       contexto por pergunta (RAG público)
  knowledge.py, rag.py  base de carreira e busca nos repositórios
  context_cache.py      cache de fontes (30 s, invalidação por mtime)
  sato_agent.py         identidade e fatos públicos do Sato Agent
  mimic.py              catálogo e planejador das imitações
static/
  js/home*.js           cena, navegação, portal, cenários e áudio da raiz
  js/lab-*.js, scene-*.js, robot-mimic.js   robô, equipamentos e natureza
  css/, data/, audio/, textures/, icons/, vendor/
templates/              home
tools/                  atualização do site, RAG, senha do chat, builds
tests/                  pytest (*.py), unitários JS (*.test.mjs), browser/ (Playwright)
docs/                   architecture, adr/, sato-agent, base-de-conhecimento, mimic-tools, rag-sync, scenic-environments
```

## Rodando localmente

```bash
pip install flask pyyaml            # lancedb e fastembed só para o RAG
python3 app.py                      # http://127.0.0.1:8080
```

| Variável | Padrão |
|----------|--------|
| `HERMES_HOME` | `~/.hermes` |
| `HERMES_RAG_PATH` | `~/rag-db` |
| `HERMES_KNOWLEDGE_DIR` | `~/hermes-private-context/knowledge` |

### Senha do chat

O chat só funciona com `HERMES_WEB_CHAT_PASSWORD_HASH` e `HERMES_WEB_CHAT_SESSION_SECRET` definidas no `.env`; sem elas, ele responde 503. Para criar ou trocar a senha sem que ela passe pelo Git ou pela linha de comando:

```bash
python3 tools/set_chat_password.py ~/.hermes/.env
```

## Testes

```bash
python3 -m pytest tests/ -q
python3 tools/check_html.py          # Jinja e balanço de tags
npm ci && npm run test:unit
npm run test:browser                 # com app.py rodando e login configurado
```

O Playwright tem dois projetos: `ui` (chat e interface) e `scenes` (WebGL, marcado com `@scene`). O CI (`.github/workflows/lab-checks.yml`) roda os testes de navegador só quando a mudança toca a web. No PR, a cena roda só com os testes essenciais (`@smoke`); todos rodam na `main`, à mão e quando a configuração dos testes muda ([ADR 0043](docs/adr/0043-testes-de-cena-essenciais-no-pr.md)). Localmente: `npm run test:browser -- --project=scenes --grep=@smoke`.

## Deploy e fluxo

- O checkout de produção fica em `/home/leona/projects/hermes-dashboard`, sempre na `main` limpa, e roda como `hermes-dashboard.service`.
- O job Hermes `update-dashboard` (`no_agent`, a cada 30 min) roda [`tools/update_dashboard.sh`](tools/update_dashboard.sh). O script só aceita fast-forward, valida numa cópia temporária, reinicia o serviço e volta à versão anterior se `/` não responder.
- Desenvolvimento acontece em branch e PR, e o merge fica com o Sato. Issues com a label `claude` são implementadas à noite pelo worker do Claude Code. Regras completas em [`AGENTS.md`](AGENTS.md); princípios e decisões em [`docs/architecture.md`](docs/architecture.md) e [`docs/adr/`](docs/adr/README.md), verificados por `tests/test_architecture.py`.
