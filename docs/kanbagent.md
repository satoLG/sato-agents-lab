# kanbagent

Página própria do site (`/kanbagent`) com o kanban pessoal do Sato: leva cada ideia da concepção até a
entrega, com datas e tempo corrido por etapa, organizado por projeto e por repositório. Decisão e
limites em [ADR 0009](adr/0009-kanbagent-pagina-com-escrita-protegida.md).

## Problema

Ideias chegam soltas (conversa, Telegram) e hoje só têm uma saída: virar issue num repositório que já
existe. Isso não serve para ideia ainda crua, para projeto novo sem repositório, nem para enxergar
quanto tempo as coisas levam e onde emperram.

## Ciclo do card

| Etapa | Entra quando | Quem move |
|---|---|---|
| `ideia` | a ideia é anotada | Sato (página) ou Hermes (API, a partir do Telegram) |
| `proposta` | o Sato Agent escreve/reescreve a proposta | Hermes (API) |
| `revisao` | proposta pronta para o Sato avaliar | Hermes (API) |
| `aprovado` (rótulo "Fila de execução") | Sato aprova; espera ser pego para executar | Sato (página) |
| `execucao` | issue criada / worker começou | sync com GitHub |
| `revisao_codigo` | PR aberto | sync com GitHub |
| `entregue` | PR mergeado ou issue fechada como concluída | sync com GitHub |
| `descartado` | Sato descarta (de qualquer etapa antes de `entregue`) | Sato (página) |

Voltas permitidas (cada uma conta como ajuste e fica registrada):

- `proposta → ideia` (comentário opcional) e `revisao → ideia` (comentário obrigatório): voltar para
  complementar a ideia; ao ir de novo para `proposta` o Hermes refaz em cima de tudo que já foi escrito.
- `revisao → proposta` ("Pedir ajuste", comentário obrigatório).
- `revisao_codigo → execucao` ("Reprovar", comentário obrigatório).

Depois que a execução começa não existe volta para ideia/proposta: só o ciclo
`execucao ⇄ revisao_codigo` até `entregue`, ou `descartado`. Proposta vazia não vai para `revisao`
(exceto pelo sync com o GitHub, que pula etapas). Na página os cards se arrastam entre as listas e só
acendem as listas permitidas por essas regras (no celular: segurar o card e arrastar).

### Hermes escreve a proposta

Quando o Sato leva um card para `proposta` (arrastando, pelo botão "Pedir proposta ao Hermes" ou pela
volta "Pedir ajuste"), entra um pedido na tabela `agent_jobs` e o card **trava** para o Sato até o
Hermes terminar (dá para abrir os detalhes, não para mover ou editar). O site dispara
`python -m hermes_dashboard.kanbagent_hermes` (via `systemd-run --user`, para não morrer num restart);
o crontab roda o mesmo comando a cada 2 minutos para pegar o que sobrar. O worker roda
`hermes chat --oneshot -s kanbagent-proposta --format stream-json`, anota cada passo como progresso
(o quadro mostra "propondo… lendo o card" ao vivo) e o Hermes grava pela API, levando o card para
`revisao`, o que fecha o pedido. Se ele sair sem gravar, travar mais de 20 min ou der erro, o pedido
falha, o card destrava e mostra o motivo com "↻ Pedir de novo". Ao voltar para `ideia` e ir de novo
para `proposta`, o Hermes reescreve em cima de tudo que já foi escrito.

## Fluxo do projeto (ADR 0021)

Cada projeto tem um fluxo: gatilho → agentes → aprovação. As duas aprovações do Sato (proposta e
merge da entrega) são fixas; o que se configura, na página Projetos, é se o passo depois de um gatilho
anda sozinho (`project_flows`, `kanbagent.FLOW_OPTIONS`):

- `auto_propor`: card criado no projeto → o Líder (`hermes`) leva o card para Proposta e o Mapeador
  escreve. Só na criação: o card que volta para Ideia espera o Sato.
- `auto_executar`: proposta aprovada → o Líder leva para Execução, se o card tem repositório (senão ele
  espera na fila de execução).

O passo automático entra na mesma transação da mudança que o disparou (`_flow_after`); o sync com o
GitHub não dispara nada. O quadro do projeto mostra o fluxo num selo que leva à página Projetos.

## Repositório e referências do card

## A ideia nasce na conversa (ADR 0019)

O quadro não tem mais formulário de ideia: o Sato conta a ideia ao **Mapeador** (DM `requisitos`).
O prompt dele leva os projetos (slug, nome, repos) e os repositórios do GitHub do Sato; quando o Sato
concorda, o Mapeador termina a resposta com `<novo_card>{"titulo", "projeto", "repo", "novo_repo"}</novo_card>`.
O worker do chat (`kanbagent_chat.create_card_from_reply`) cria o card em `ideia` com as mensagens do
Sato desde o último card criado naquela conversa (a ideia original continua sendo as palavras dele) e
troca o bloco por "Card #N criado em Projeto". Erro (JSON torto, repo inválido) aparece na conversa.
Só o Mapeador, só na DM dele.

Cada projeto tem o seu quadro (`/kanbagent/projetos/<slug>`, abas no topo; `/kanbagent` mostra todos).
Card com repositório e sem projeto vai para o projeto que já tem o repo ou para um projeto novo com o
nome dele (`kanbagent._project_for_repo`), na criação e ao trocar o repositório.

Ao anotar a ideia, o repositório vem da lista do GitHub do Sato (`kanbagent_github.py`, cache de 10 min,
mesmo token do executor) ou é um **repositório novo** (privado por padrão), que o executor cria antes de
planejar. O repositório só muda até a proposta ser aprovada; depois fica fixo. Issues e PRs não são
ligados à mão: nascem do fluxo. Links e arquivos de referência entram enquanto a ideia amadurece
(ideia, proposta, revisão) e seguem com o card.

## O time (ADR 0014)

| Agente | Motor | Etapa | Faz |
|---|---|---|---|
| Mapeador | Hermes, perfil `requisitos` | Proposta | escreve a proposta/spec com critérios de aceite |
| Planejador | Claude Sonnet (Opus se grande) | início da Execução | quebra a spec em tarefas que cobrem todos os critérios |
| Programador | Claude, nível por tarefa | Execução | faz as tarefas, artefatos, `specs/card-N.md` e o PR |
| Revisor | Hermes, perfil `revisor` (+ Claude em diff grande) | Revisão de código | confere o PR critério por critério |
| Líder | Hermes `default` (o núcleo) | nenhuma | o Sato Agent principal: cria cards, comenta, coordena e conversa |
| Vendedor | persona da home (`personas/sato_agent.md`) no Hermes `default` | nenhuma | só conversa, como responde aos visitantes |

### Ajustar os agentes sem código (ADR 0022)

Em `/kanbagent/agentes/<slug>` (botão de engrenagem na página Time) o Sato muda, por agente:

| Campo | Onde vale | Limite |
|---|---|---|
| Nome | chat, @menção (o nome padrão continua valendo), prompts dos colegas, páginas | uma palavra, 2–20, único, não reservado |
| Cargo, frase curta, resumo, cor | páginas e prompts | 60 / 100 / 400 caracteres, `#rrggbb` |
| Faz / Não faz | descrição do papel nos prompts | 6 linhas de 120 / 300 caracteres |
| Instruções | fim de todo prompt dele: chat e a tarefa da etapa (proposta, plano, cada tarefa, revisão) | 2000 caracteres |
| Motor e reserva | ver abaixo (ADR 0023) | id de modelo `dono/modelo` até 100 |

O Vendedor só muda a aparência: o que ele diz é a persona pública (`personas/sato_agent.md`). Fica no
código: o perfil do Hermes, etapa de cada agente, permissões (quem escreve proposta, move, aprova,
delega, cria card), limites (ferramentas, tempo, tarefas, delegações) e o modelo da execução, que sai do
plano. As instruções entram com um aviso de que não vencem as regras do pedido; isso orienta o modelo,
mas quem garante as regras é o servidor, que recusa o que o papel não permite. Os ajustes ficam em
`agent_settings` (JSON só com o que difere do padrão); campo apagado volta ao padrão.

### Motor e reserva por agente (ADR 0023)

Cada agente (menos o Vendedor) tem um motor principal e, se o Sato ligar, um motor reserva:

| Motor | O que roda | Quem pode |
|---|---|---|
| Hermes (perfil) | o perfil do agente com o modelo do perfil | todos |
| Hermes com outro modelo | o mesmo perfil (skills, memória, ferramentas) com `hermes -m dono/modelo` | todos |
| Claude Haiku / Sonnet / Opus | Claude Code sem ferramentas, só conversa | Líder, Planejador, Programador |

- Mapeador e Revisor ficam nos motores Hermes: a proposta e a revisão do PR usam as ferramentas do
  perfil, e o motor vale para o chat **e** para a etapa (`kanbagent_hermes.run_chain`).
- Planejador e Programador: o motor vale só para o chat. A execução continua no Claude Code, com o
  modelo de cada tarefa escolhido pelo plano.
- A reserva entra quando o principal falha: erro, limite do provedor, tempo esgotado ou resposta vazia.
  A mensagem guarda `motor` e `aviso`; o chat mostra "pela reserva · <motor>" com o erro do principal.
  Se os dois falham, o erro mostra os dois.
- O Hermes continua com os provedores reserva do próprio perfil (`fallback_providers`), que agem antes.
- Modelo pago no OpenRouter gasta crédito; o custo do Claude soma as tentativas.

### O Líder delega (ADR 0020)

No chat (DM do Líder ou grupo de um card), o Líder pode pedir ajuda ao time terminando a resposta com até
dois blocos `<delegar para="slug">pedido</delegar>` (slugs: `requisitos`, `planejador`, `programador`,
`revisor`). O worker troca cada bloco por "@Nome, pedido" e cria a resposta pendente de cada agente na
mesma conversa (`agent_messages.tipo='delegado'`, `origem` = a mensagem do Líder, `pedido`). Quando o
último responde (ou falha), entra o fechamento do Líder (`tipo='fechamento'`), que junta as respostas
para o Sato e não delega de novo. Limites: 2 agentes por resposta, uma rodada, 20 pedidos em 24 h
(`DELEGATIONS_PER_DAY`); o que passa disso vira aviso na própria mensagem. Pedidos ficam na conversa do
Líder, não na DM do agente. Ninguém mais delega.

Você (Sato) aprova a proposta e a entrega. O Líder é o Sato Agent principal (Hermes `default`, autor
`hermes` dos eventos): cria cards, comenta e chama o Mapeador, mas não escreve proposta: a API recusa. Ele
tem robô de carcaça preta e olhos vermelhos e fala no grupo do card (`@Líder`). O Vendedor é a persona da
home no chat do time: responde com as mesmas instruções e fatos que a home usa, pra testar o tom; não
entra nos grupos dos cards. Os perfis ficam em
`~/.hermes/profiles/<perfil>/` (SOUL.md próprio, `KANBAGENT_AGENT` no `.env`). A página **Time** mostra
cada agente, o que está fazendo e quanto já custou. O avatar é o robô da home em 3D, com carcaça e LED
do visor nas cores do agente (`static/js/team-bots.js`, um só WebGL para a página, 24 fps, pausa fora
da tela); no resto do quadro vai um PNG parado do mesmo robô.

**Grupos dos cards** (na lista do chat): cada card em que o time já agiu vira um grupo com as passagens
de etapa entre os agentes, geradas do histórico (zero token). Escreva lá e cite `@Mapeador`, `@Planejador`,
`@Programador` ou `@Revisor` (até dois) para eles responderem; sem citação, ninguém responde.

**Conversar** abre um chat direto com o agente (`/kanbagent/time/<agente>`), estilo Slack: lista de
conversas à esquerda, mensagens à direita. A resposta é gerada pelo worker `kanbagent_chat` (disparado
ao enviar): Mapeador e Revisor respondem no próprio perfil Hermes; Planejador e Programador respondem
pelo Claude (Sonnet) como `agent`, sem repositório nem ferramentas. Cada agente recebe o seu papel, as
últimas 12 mensagens, os cards citados com `#N` (com os últimos acontecimentos) e um retrato do quadro
(ADR 0025, `kanbagent_board.py`): o Líder vê todos os projetos, o que está em andamento e o que acabou de
acontecer; cada agente de etapa vê a própria última ação inteira, os cards em que agiu e o que está na
etapa dele agora. Citar um projeto pelo nome traz o quadro dele.

**O Revisor revê o veredito pelo chat** (ADR 0026): se o Sato discutir a revisão e o Revisor mudar de
conclusão (ou o Sato pedir), ele termina a resposta com `<novo_veredito card="N">VEREDITO: …</novo_veredito>`.
O worker valida (card em Revisão de código e livre; APROVAR só com `ok` em todo critério não visual), troca o
veredito do card, comenta no PR e deixa o anterior no histórico. Aprovar e fazer merge seguem no card.

**Mapeador e Planejador também agem pelo chat** (ADR 0027): o Mapeador grava a proposta combinada com
`<nova_proposta card="N">…</nova_proposta>` (só antes da aprovação, com critérios; a anterior fica num
comentário e o card vai para Em revisão). O Planejador grava o plano com `<novo_plano card="N">{JSON}</novo_plano>`
(só com a spec aprovada, cobrindo todos os critérios); fica em `card_plans` e a próxima execução usa ele em
vez de planejar. O Programador não tem ação pelo chat. Uma pergunta por vez por agente; sem resposta em 20
min, a mensagem aparece como falha. O custo do chat do Claude entra no custo do agente na página Time.

## A proposta é a spec (ADR 0013)

A proposta do Hermes tem formato fixo e a parte que importa para a entrega é:

```
**Critérios de aceite**
- C1: o botão baixa um CSV com cabeçalho — verificar: teste
- C2: vírgula no título sai entre aspas — verificar: `pytest tests/test_csv.py`
- C3: o botão fica ao lado do filtro — verificar: visual

**Decisão de arquitetura** — não   (ou "sim: <qual>", que exige ADR no PR)

**Dúvidas** — nenhuma
```

- Sem critério, **Aprovar** fica desligado (e a API recusa `revisao → aprovado`). Dúvida em aberto só
  pede confirmação.
- O plano marca em cada tarefa os critérios que ela atende; critério sem tarefa faz o planejador
  refazer o plano uma vez, depois falha.
- O PR leva `specs/card-N.md` (ideia, proposta e ajustes pedidos nas reprovações).
- A revisão responde `- Cn: ok|falha` para cada critério; o código troca APROVAR por AJUSTAR se faltar
  `ok` num critério não visual ou se a ADR pedida não veio. Critério visual fica em "Para você conferir".
- AGENTS.md / CLAUDE.md do repositório são a constituição: o planejador lê, a revisão recebe o texto, e
  o comentário do plano avisa quando o repositório não tem nenhum dos dois.

## Claude executa o card (níveis por tarefa)

Levar um card da Fila de execução para `execucao` (ou reprovar a entrega em `revisao_codigo`) exige
repositório ligado e abre um pedido `execucao`; o card trava e o quadro mostra "executando… <passo>".
O worker `python -m hermes_dashboard.kanbagent_exec` (disparado como o do Hermes, crontab a cada 5 min)
repete a segurança do worker de issues: clona como o usuário do site, roda o Claude Code como `agent`
(sem sudo e sem token do GitHub) numa cópia, traz os commits por `git bundle` e publica o branch
`kanbagent/card-N`.

1. **Plano**: o Sonnet (ou o Opus quando a proposta diz "Tamanho: grande") lê `CARD.md` e o
   repositório e escreve `PLAN.json`: mini tarefas autocontidas, cada uma com nível
   `free | haiku | sonnet | opus` pela regra objetiva (`RUBRIC` em `kanbagent_exec.py`; na dúvida o
   mais barato) e um comando de checagem. O plano vira comentário do `claude` no card.
2. **Escada**: cada tarefa começa no nível marcado e sobe free → haiku → sonnet → opus, 2 tentativas
   por nível. Passa quem faz commit e deixa a checagem verde; entre tentativas o branch volta e o erro
   vai para a próxima. `free` é um modelo gratuito do OpenRouter (`KANBAGENT_FREE_MODEL`) e só vale em
   repositório público; em privado a escada começa no haiku.
3. **Entrega**: roda o `final_check`, publica o branch, abre (ou comenta) o PR, liga ao card e move
   para `revisao_codigo` com os níveis usados. Qualquer falha destrava o card com o motivo e
   "↻ Pedir de novo". Numa reprovação, o texto do Sato vai para o planejador e o trabalho continua no
   mesmo branch/PR. Log por card em `~/.hermes/logs/kanbagent-exec/`.

## Hermes revisa o PR

Entrar em `revisao_codigo` (pelo Claude ao entregar, ou pelo Sato) abre um pedido `revisao_codigo`; o
card trava com "revisando… <passo>". O worker `python -m hermes_dashboard.kanbagent_review` (disparado
pelo executor/site, crontab a cada 5 min) lê o diff do PR ligado ao card e pede ao Hermes um parecer
que começa com `VEREDITO: APROVAR` ou `VEREDITO: AJUSTAR`. O Claude faz uma segunda revisão (Sonnet;
Opus se alguma tarefa precisou do opus) quando o diff passa de 400 linhas, quando houve trabalho opus
ou quando o Hermes não dá veredito. Um AJUSTAR vence. O parecer vira comentário no PR e no card.

Com a revisão concluída, o card mostra o parecer e dois botões: **Aprovar (merge)** faz o merge
(squash) do PR e leva o card para `entregue`; se o merge falhar, o card fica onde está com o motivo.
**Reprovar** volta para `execucao` com o parecer pré-preenchido como texto, o que dispara o executor de
novo no mesmo branch. Arrastar continua valendo pelas mesmas regras.

## Esforço x espera

O tempo corrido de uma etapa (da entrada à saída) não é trabalho: um card esperando você abrir não gastou
esforço nenhum. Por isso cada etapa se divide em:

- **agente:** soma dos pedidos ao Hermes/Claude daquela etapa (`agent_jobs`, de `started_at` a `finished_at`);
- **você:** segundos com a página do card aberta, visível e com interação nos últimos 60 s. A página avisa
  `POST /kanbagent/card/<id>/presenca` a cada 15 s; o servidor credita só o tempo real desde o aviso
  anterior (no máximo 30 s), então avisar mais vezes não infla, e etapa fechada não conta (`card_attention`);
- **espera:** o resto. Etapas que esperam uma ação sua (`USER_STAGES`: ideia, em revisão, fila de execução,
  revisão de código) aparecem no quadro com ampulheta em vez de cronômetro.

O card mostra Esforço, Espera e Decorrido; as barras por etapa e as métricas separam os dois. Histórico
anterior a esta mudança não tem medição de atenção: o esforço dele é só o tempo do agente.

## Custo da execução

Cada chamada do Claude (planejar, tarefa, revisão) grava uma linha em `card_runs` com modelo, turnos e o
`total_cost_usd` que a CLI informa (equivalente em API, não o desconto exato da assinatura). O card mostra
o total e o gasto por modelo. O que mais custa é o número de sessões, não o trabalho: cada tarefa abre uma
sessão nova que relê o repositório e o `CARD.md`. Por isso:

- o planejador roda em sonnet (opus só se a proposta for "grande") e agrupa passos: pequeno = até 2
  tarefas, médio = até 4;
- tentativas por nível: free e haiku 2x, sonnet e opus 1x (sobe de nível em vez de repetir o caro); o nível
  em que a tarefa começa tem 2 tentativas;
- teto por execução (`KANBAGENT_CARD_BUDGET_USD`, padrão 5): ao passar, a execução para antes da próxima
  tarefa, o trabalho feito fica no branch e o card mostra o motivo.

## Artefatos (o que a execução devolve)

Quando o card pede um arquivo como resultado (imagem, sprite, documento, página HTML), o executor salva a
versão final em `../entregas/`, fora do repositório. No fim da execução esses arquivos (até 20, 20 MB cada,
sem seguir links) viram **Artefatos** no card, independentes do PR. Imagem (tipo conferido pelos bytes)
abre direto; SVG, HTML, PDF e texto abrem isolados com CSP `sandbox` (origem opaca, sem cookies nem acesso
ao site); o resto baixa. Mesmo nome numa nova rodada substitui o anterior. Card que só gerou artefato, sem
commit, vai para "Revisão de código" sem PR: o Sato confere e entrega.

Card aprovado sem repositório (criado antes da escolha obrigatória) ainda pode receber um, ou "novo",
enquanto espera na fila; depois de definido, trava.

## Imagens de perfil

Cada autor do histórico (sato, hermes, claude, github-sync) aparece com uma imagem. Os padrões ficam em
`static/avatars/`; a página **Ajustes** troca por PNG, JPEG ou WebP (até 2 MB, conferido pelo conteúdo,
SVG recusado), salvo em `kanbagent-avatars/` ao lado do banco. `GET /kanbagent/avatar/<autor>` serve a
atual com `?v=<mtime>` para furar o cache; "Padrão" apaga a enviada.

## Modelo de dados (banco próprio `kanbagent.sqlite3`)

- `projects` — slug, nome, descrição, criado_em, arquivado_em.
- `repos` — full_name (`owner/repo`).
- `project_repos` — projeto ↔ repositório (N:N; um projeto pode envolver vários repos).
- `cards` — projeto, repo opcional (qualquer um do GitHub; entra no projeto sozinho) ou `novo_repo` (+ `novo_repo_publico`) que o executor cria, título, `ideia_original` (nunca sobrescrita),
  proposta (markdown), `etapa_atual` (cache), criado_em, atualizado_em.
- `card_links` — issues/PRs ligados ao card pelo próprio fluxo (executor, Hermes, API), não pela página.
- `card_refs` — referências da ideia: links e arquivos anexos (em `~/.hermes/kanbagent-files/<card>/`, baixados sempre como anexo). Seguem para o Hermes (proposta) e para o Claude (`../refs/` no plano).
- `events` — `stage_change` | `comment` | `link_added` | `proposal_updated`, de/para etapa, autor
  (`sato` | `hermes` | `github-sync`), texto, `occurred_at` UTC. **Só INSERT.**

## Regras

1. **Eventos são a fonte da verdade do tempo.** `etapa_atual` é cache do último `stage_change`,
   gravado na mesma transação. Durações e métricas saem sempre de `events`; correção é evento novo.
2. **Uma única função de transições** (`can_transition`), usada pela página, pela API e pelo sync.
   Transição inválida → 409.
3. **Idempotência**: sync com o GitHub repetido ou atrasado não duplica evento; criações pela API aceitam
   ID do cliente (como a fila do chat, ADR 0004).
4. **UTC no banco**, exibição em `America/Sao_Paulo`.
5. Migrações só aditivas.

## Métricas (primeira versão)

Tempo corrido por etapa e total (ideia → entregue); por projeto e repositório: tempo médio por etapa,
onde os cards ficam parados, entregues no período, voltas de ajuste. Esforço real (tempo ativo) fica
fora da primeira versão.

## O que existe

- Páginas (login do site): `/kanbagent` (quadro de todos os projetos), `/kanbagent/projetos/<slug>`
  (quadro de um projeto, com filtro por repo), `/kanbagent/conversas` e `/kanbagent/time/<agente>` (chat),
  `/kanbagent/card/<id>` (ideia, proposta editável, aprovar / pedir ajuste / descartar, links do GitHub,
  linha do tempo e tempo por etapa), `/kanbagent/metricas`, `/kanbagent/projetos`. Funciona sem JS;
  `static/js/kanbagent.js` só adiciona conforto (filtro automático, confirmação de descarte).
- API JSON em `/kanbagent/api/...` (`projects`, `cards`, `cards/<id>`, `cards/<id>/proposal|stage|comments|links`,
  `metrics`, `sync`). Aceita a sessão do site (com `X-Chat-CSRF`) ou `Authorization: Bearer
  $KANBAGENT_API_TOKEN`; sem token configurado no servidor, a via por token fica fechada (503). Pelo
  token, o autor registrado é `hermes`.
- Sync: `python -m hermes_dashboard.kanbagent_sync` (cron) ou o botão "Sincronizar GitHub". Só mexe em
  cards de `aprovado` em diante, usa as datas do GitHub e pode rodar quantas vezes quiser.

## Ordem de construção

Feito: módulo de domínio, API com token, página com quadro/detalhe/métricas/projetos e sync.

Fora deste repo (no Hermes): skill "anota" (Telegram → card em `ideia`) e skill de proposta do Sato
Agent (lê card + repos + `estilo-sato.md`, escreve em pt-BR, move para `revisao`). Acesso: o login que o
site já tem (senha do chat) protege dashboard e kanbagent; só a home é pública — ver ADR 0010.

## Evals

Como medir se o time de agentes melhora ou piora a cada mudança: [evals.md](evals.md) (ADR 0015).
