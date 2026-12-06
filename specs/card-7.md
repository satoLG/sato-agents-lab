# Card 7: Vendedor responder sobre design patterns via RAG ou busca nos códigos

Spec aprovada no kanbagent. O PR atende a cada critério de aceite abaixo; a revisão confere um a um.

## Ideia original

Melhorar as respostas do agente vendedor quando perguntado sobre o uso de design patterns do Léo Sato.

O vendedor precisa ter acesso ao RAG ou, pelo menos, saber buscar dados dos códigos dele para responder quando alguém quiser saber detalhes do que já foi implementado até hoje.

Necessidade: o agente vendedor responder sobre design patterns do Sato com base no RAG ou na busca nos repositórios/códigos dele.

## Proposta aprovada

**Problema** — O agente vendedor (Sato Agent no chat `/`, robô `guide:hermes`) responde sobre os design patterns do Léo Sato com conhecimento geral do modelo. O RAG do site já indexa commits, PRs, issues e READMEs de todos os repos satoLG (LanceDB em `~/rag-db`, sincronizado diariamente), mas o contexto do chat só lê o índice quando a pergunta traz palavras como `repo/commit/rag/git` — "design pattern" não dispara a leitura. Não há busca por tema no RAG nem fallback nos códigos.

**Proposta**
- Incluir termos de design patterns / padrões de projeto nos gatilhos que disparam leitura das fontes em `chat_context.collect` (usado por `sato_agent.context` no chat do vendedor).
- Quando a pergunta for sobre design patterns, fazer busca semântica no RAG (`rag.search`) e anexar os hits (commits, PRs, issues, READMEs) como fontes da resposta preparada pelo servidor, com links públicos do GitHub.
- Sem hits no RAG para o tema, o vendedor informa que não tem essa informação nas fontes indexadas, sem inventar padrões nem afirmar que o Léo não os usa.
- Cobrir com testes e manter `python3 -m pytest tests/ -q` passando (contexto continua no servidor, chat continua sem tools).

**Critérios de aceite**
- C1: Pergunta com "design pattern" ou "padrão de projeto" dispara leitura do índice RAG no contexto do vendedor — verificar: teste em `chat_context.collect` (ou `sato_agent.context`) retorna chave `rag` preenchida sem erro.
- C2: Com hits no RAG para o tema, a resposta do vendedor cita ao menos um link público do GitHub como fonte — verificar: teste de fluxo do job do chat com RAG populado (ou stub), ou visual.
- C3: Sem hits, o vendedor não inventa padrões e diz que não tem a informação nas fontes — verificar: teste.
- C4: O chat continua sem tools e o contexto é preparado pelo servidor — verificar: `python3 -m pytest tests/ -q` passa.

**Por que assim** — Reaproveita `satoLG/sato-agents-lab`: chat privado existente (`web_chat.py`, `warm_runner` sem tools), RAG já indexado (`rag.py`, `catalog`/`search`, sync via `update-rag.sh`, cron 11:00 UTC) e contexto do servidor (`chat_context.collect`). Segue ADR 0003 (chat sem tools, contexto redigido pelo servidor) e princípio 1 (monólito modular, sem serviço novo). `estilo-sato.md` não registra regras de stack, então não há preferência contrária a reaproveitar.

**Artefatos** — nenhum (entrega é código no repositório).

**Fora** — busca no código-fonte atual dos repositórios (não está indexado no RAG; exigiria GitHub Code Search ou clonagem local), mudança de stack/banco, dashboard, deploy, ADR.

**Decisão de arquitetura** — não.

**Tamanho** — pequeno.

**Dúvidas**
1. Quer também busca no código-fonte atual dos repos (além do histórico indexado no RAG)? Se sim, qual mecanismo prefere — GitHub Code Search ou clonagem local dos repos? Isso muda a proposta.
2. Quais termos disparam a busca — só "design pattern"/"padrão de projeto" ou também nomes de padrões (singleton, factory etc.)?

## Ajustes pedidos na revisão

- 2026-12-06: Nada foi feito, não entendi… falou que não passou nos critérios de aceite sem nem ter feito a tarefa
