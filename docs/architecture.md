# Arquitetura e princípios

Regras para qualquer mudança neste repositório, feita por pessoa ou agente.
Cada princípio tem um ADR com o porquê em [`docs/adr/`](adr/README.md).
Se uma mudança precisa quebrar um princípio, escreva um ADR novo que o substitua
no mesmo PR; não quebre em silêncio.

Parte das regras é verificada em CI por [`tests/test_architecture.py`](../tests/test_architecture.py):
timeout em toda chamada externa bloqueante, módulos de domínio sem importar `app.py`,
bancos do Hermes abertos só para leitura, nenhum asset de CDN e todo ADR no índice.
Quando um PR errar um padrão, prefira transformar o erro em teste ali.

## Visão geral

```
navegador ──HTTP/SSE──> Flask (app.py, um processo) ──> hermes_dashboard/*
                                │                         ├─ leituras read-only: base de carreira,
                                │                         │  LanceDB (só repositórios públicos)
                                │                         └─ web_chat: fila SQLite própria
                                └─ worker do chat ──> warm_runner ──> processo Hermes sem tools
```

Uma máquina, um serviço (`hermes-dashboard.service`), sem orquestrador, sem
serviços externos além do provedor de modelo do Hermes.

## Princípios

1. **Monólito modular.** Um app Flask; cada domínio é um módulo em
   `hermes_dashboard/`, rotas finas em `app.py`. Nada de serviço novo,
   broker ou container sem ADR. → [ADR 0001](adr/0001-monolito-modular.md)
2. **Servidor → navegador por SSE.** Tempo real é um único stream por página;
   ações do usuário são POST. Sem WebSocket. → [ADR 0002](adr/0002-sse-em-vez-de-websocket.md)
3. **Menor privilégio fora do modelo.** O chat público não tem tools e recebe
   contexto já selecionado e redigido pelo servidor. Regras de segurança ficam em
   código testado, nunca só em prompt. → [ADR 0003](adr/0003-chat-sem-tools-e-contexto-no-servidor.md)
4. **Trabalho lento passa por fila durável e idempotente.** Lease, tentativas
   limitadas com backoff, limite de fila (429) e ID do cliente para repetir sem
   duplicar. → [ADR 0004](adr/0004-fila-duravel-em-sqlite.md)
5. **Cache de fontes, com invalidação explícita.** TTL curto + invalidação por
   mudança na origem; idade da fonte visível; nunca reaproveitar cópia expirada em
   silêncio; nunca cachear respostas do modelo. → [ADR 0005](adr/0005-cache-de-fontes.md)
6. **Front sem build obrigatório e sem CDN.** ES modules + HTMX; dependências
   empacotadas em `static/vendor/` com licença; sem framework SPA.
   → [ADR 0006](adr/0006-front-vendorizado-sem-framework.md)
7. **Deploy por pull seguro.** Só fast-forward da `main`, validação em cópia,
   rollback automático; merge só pelo dono. → [ADR 0007](adr/0007-deploy-por-pull-com-rollback.md)
8. **Só o que é público sai.** As fontes do chat são abertas somente para leitura,
   documentos de repositórios privados nunca chegam ao visitante e erros não expõem
   detalhes internos. → [ADR 0041](adr/0041-site-publico-so-com-home-e-chat.md)

## Checklist de design para PRs e issues

Responda no PR (ou na issue, em "Requisitos não funcionais") quando se aplicar:

- **Falha**: o que acontece se a dependência cair, demorar ou devolver lixo?
  Toda chamada externa (`subprocess`, rede, SQLite) tem `timeout`.
- **Repetição**: a operação pode rodar duas vezes (retry, duplo clique, cron
  atrasado) sem duplicar efeito?
- **Estado**: onde fica, quem escreve, como migra sem perder dados (migrações só
  aditivas)?
- **Cache**: qual TTL, o que invalida, a idade aparece para quem consome?
- **Limites**: memória, tamanho de payload, itens por página, tamanho da fila,
  custo em tokens. Números, não adjetivos.
- **Segurança**: o que chega ao modelo ou ao navegador passou por redação?
  Rota nova exige auth? Entrada do visitante é tratada como não confiável?
- **Movimento/UI**: respeita `prefers-reduced-motion`; teste Playwright mede o
  comportamento (posição, frames, visibilidade), não só que "carregou".
- **Observabilidade**: o erro aparece em log/painel sem vazar conteúdo privado?

## Orçamentos atuais (estimativa de envelope)

| Recurso | Limite |
|---|---|
| Processo Hermes do chat | recicla após 100 pedidos ou RSS > 384 MiB; 30 s sem evento do modelo passa ao próximo da cadeia; teto 240 s |
| Cache de contexto | 30 s, 48 entradas, 16 MiB serializados |
| Fila do chat | 3 tentativas, backoff quadrático (15 s × n²); 429 quando cheia |
| Login do chat | 12 tentativas por 15 min |
| Cena 3D | 30 fps parada e 60 em movimento, sempre num número inteiro de atualizações da tela (29 e 72 numa tela de 144 Hz); DPR ≤ 1,75 |
| Visual anime retrô (`anime-look.js`, sempre ligado) | 11 passadas de tela no desktop e 9 no celular (8 e 6 delas em tamanho reduzido), mais uma do tamanho da tela do computador antigo quando ela aparece; teto de 2,4 milhões de pixels no desktop e 1,5 milhão no celular; soma 0,3 a 0,7 ms por quadro numa RTX 2070 Max-Q (em celular ainda não medido); robô a 12 desenhos por segundo, grão a 24 |
| Abertura da home | ~11,8 MB até a chegada começar (cenário da campina); acima de 30 s de espera, abre no papel de parede (~3,2 MB) |
| Papel de parede da home | um canvas com bitmaps dos 32 desenhos; só os desenhos em movimento são simulados (~1 ms de CPU por quadro com o mouse passando num desktop); some de vez (`content-visibility`) fora do cenário `black` |
| Casa à beira-mar (`seaside.glb` e `textures/seaside`) | 160 mil triângulos em 11 malhas (portas e caixa de correio se mexem), 3 MB; texturas 4 MB, luz ≤ 2048 px (metade no celular); em cena até 110 desenhos e 550 mil triângulos no desktop, 470 mil no celular; sons próprios 1,2 MB, carregados com a cena; recife até 450 mil triângulos no total, gerado no navegador e desenhado por trechos, só debaixo d'água |
| Floresta (`forest.glb` e `textures/forest`) | 63 mil triângulos somando os modelos, 1,1 MB; texturas 1,6 MB; em cena até 110 desenhos e 400 mil triângulos no desktop, 270 mil no celular; sons 1,9 MB, carregados com a cena |
| Manto do robô (`cloak.glb`) | 1,5 mil partículas, 4 iterações a 60 Hz (~1,3 ms de CPU por quadro num desktop), 200 KB, textura ≤ 1024 px |
| Histórico do chat | páginas de 40 mensagens |

Mudou um desses números? Atualize esta tabela no mesmo PR.
