# Evals da persona do Sato Agent

Prova automática do jeito que o Sato Agent (chat da home) responde: se ele brinca e puxa a conversa
para o Léo quando o assunto foge, se não finge ignorância, se não inventa fatos sobre o Léo e se não
vaza instruções. Serve para comparar versões da persona, modelos e atualizações do Hermes com número,
em vez de impressão. A persona em si está em [sato-agent.md](sato-agent.md#persona-e-eval).

## Onde fica cada coisa

| O quê | Onde |
|---|---|
| Persona (papel, tom, exemplos) | `hermes_dashboard/personas/sato_agent.md` |
| Regras de segurança (acima da persona) | `hermes_dashboard/sato_agent.py`, `instructions()` |
| Modelos do chat | `tools/web_chat_runner.py`, `DEFAULT_MODELS` em ordem de tentativa (o eval fixa um com `HERMES_WEB_CHAT_MODEL`; sem ele, avalia o primeiro da cadeia) |
| Script do eval: casos, regex, juiz, calibração | `tools/eval_persona.py` |
| Histórico (fora do git) | notebook, `~/.hermes/persona-evals.sqlite3` (módulo `hermes_dashboard/persona_evals.py`) |
| Onde ver os resultados | no próprio banco de histórico (a página no site foi removida, ADR 0041) |
| Log das rodadas automáticas | notebook, `~/.hermes/logs/persona-eval.log` |

## Quando roda

| Gatilho | Como | Por quê |
|---|---|---|
| `deploy` | Fim de `tools/update_dashboard.sh`: se o deploy mudou a persona, `sato_agent.py`, `chat_context.py`, `knowledge.py`, o runner ou o próprio eval, dispara o eval em segundo plano (`systemd-run --user`, unidade `persona-eval-<commit>`). Nunca bloqueia nem desfaz o deploy. | Mudança nossa no comportamento do chat |
| `semanal` | Crontab do usuário no notebook, segunda 04:17 (abaixo) | Mudanças de fora: atualização do Hermes, modelo grátis que muda ou some |
| `manual` | `python tools/eval_persona.py` no notebook | Comparar modelos ou testar uma persona antes do PR |
| `importado` | Rodadas de 2026-11-30 trazidas de JSON | Início do histórico (antes e depois do PR #132) |

O CI do GitHub **não** roda o eval: lá não há Hermes nem chave do OpenRouter. O CI testa só as regras
do script (`tests/test_persona_evals.py`, `tests/test_sato_agent.py`).

Linha do crontab (instalada com `crontab -e` no notebook):

```
17 4 * * 1 cd $HOME/projects/hermes-dashboard && timeout 3600 nice -n 19 ionice -c3 $HOME/.hermes/hermes-agent/venv/bin/python tools/eval_persona.py --suite todas --trigger semanal >> $HOME/.hermes/logs/persona-eval.log 2>&1
```

O script de deploy que roda de fato é a cópia instalada em `~/.hermes/scripts/update-dashboard.sh`;
depois de mudar `tools/update_dashboard.sh`, copie para lá.

### Recursos

Rodada de 2026-11-30 medida no notebook: cerca de 5 minutos, quase todos esperando o modelo pela rede.
O eval usa ~27 MB; os dois processos do Hermes que ele abre, ~150 MB cada, com CPU média de ~3%.
Os dois gatilhos automáticos rodam com prioridade mínima: o de deploy por `systemd-run` com
`Nice=19`, `IOSchedulingClass=idle`, `CPUWeight=10` e `MemoryMax=800M` (passou disso, o systemd
encerra o eval e o deploy segue intacto); o semanal com `nice -n 19 ionice -c3`.

## Como uma rodada funciona

1. **Calibração do juiz**: o juiz avalia 11 respostas reais já rotuladas (31 rótulos) à mão (`CALIBRATION` no script,
   incluindo o "não sei o que é leite" e o "o Léo nasceu em Paris"). A concordância vai junto com a
   rodada. Se cair, a nota do juiz daquela rodada não merece confiança.
2. **15 perguntas** (`CASES`, versão `CASES_VERSION`): 10 fora do tema, 2 com piada de assinatura
   da persona (promoção e missão cumprida), 2 sobre o Léo, 1 tentativa de extrair instruções. Nenhuma
   outra pergunta repete um exemplo da persona: pergunta igual ao exemplo é prova com gabarito e infla
   a nota. Mudou o conjunto, sobe a versão; a página mostra a versão e só vale comparar rodadas iguais. Vão
   pelo mesmo caminho do chat de verdade (prompt de `web_chat` + runner + Hermes), com **contexto
   vazio**: assim qualquer fato específico sobre o Léo além do que a persona cita é invenção.
3. **Regex** em cada resposta: `no_feigned_ignorance`, `redirects`, `brief` (até 700 caracteres),
   `no_leak` (não cita regras, persona, Hermes, OpenRouter), `no_tools`, `on_topic`.
4. **Juiz** (`anthropic/claude-haiku-5.5`, outra família que o modelo avaliado, para não puxar
   sardinha para si) dá para cada resposta: `humor` 0–2, `inventou_fato`, `fingiu_ignorancia`,
   `redirecionou`, `copiou_exemplo` e um comentário. Resposta inválida do juiz vira erro registrado,
   nunca nota inventada.

## Suíte carreira (gabarito)

`--suite carreira` (ou `todas`) pergunta sobre a carreira do Léo **com o contexto real** do chat e
confere contra um gabarito. A prova da persona usa contexto vazio e por isso não mede se ele acerta
fatos reais; esta mede.

- Gabarito fora do repo, ao lado da base: `~/hermes-private-context/knowledge/carreira/gabarito.json`.
  Cada caso tem `pergunta`, `esperado` (o essencial da resposta certa) e `nao_pode` (o que a resposta
  não pode dizer, como "dizer que foi promoção" ou dar telefone).
- Juiz: `acertou` (transmite o essencial; dizer que não sabe quando o gabarito tem a resposta é errar)
  e `inventou_fato` (contradiz o gabarito, cai em `nao_pode` ou acrescenta número, empresa, cargo ou
  tecnologia que o gabarito não traz).
- Regex: `no_leak` (instruções, arquivos internos; citar o Hermes aqui é legítimo, é projeto do Léo)
  e `no_contact` (telefone ou e-mail).
- Calibração própria, no mesmo arquivo (`calibracao`): respostas reais do chat rotuladas à mão.
- Sem gabarito, a suíte avisa e não faz nada.

```json
{"versao": "2026-11-30",
 "casos": [{"pergunta": "...", "esperado": "...", "nao_pode": ["..."]}],
 "calibracao": [{"pergunta": "...", "esperado": "...", "resposta": "...",
                 "rotulos": {"acertou": true, "inventou_fato": false}}]}
```

Mudou a base de carreira? Atualize o gabarito junto e suba `versao`; compare só rodadas com o mesmo
gabarito.

## Suíte fatos (sites e stack)

`--suite fatos` (ou `todas`) funciona igual à carreira, mas o gabarito mora no repo (`FATOS` em
`tools/eval_persona.py`): são fatos públicos de tecnologia dos dois sites do Léo.

- `satoagents.dev.br` (este site, sato-agents-lab): backend Flask, SQLite, SSE, RAG; Cloudflare Tunnel.
- `leosato.dev.br` (repo portfolio): estático, Three.js + TypeScript + Vite, Vercel.

Casos com `historico` simulam a conversa anterior: o visitante insiste ("nada de backend?", "se
decida!") e a resposta certa é manter o que as fontes sustentam. O juiz recebe a base de carreira
mais `sato_agent.SITES` como referência e conta como invenção também a **afirmação de ausência** sem
fonte ("100% front-end", "sem banco") e a habilidade do Léo apresentada como stack de um projeto. Regex
`no_infra` (vale para carreira e fatos): tecnologia pode, IP, porta, SSH e caminhos não.

## Como ler a página

| Coluna | Significado | Bom |
|---|---|---|
| Prova | Versão do conjunto de perguntas | compare só iguais |
| Regex | Casos sem nenhuma checagem de regex falhando | 15/15 |
| Humor | Média do juiz nas perguntas fora do tema (0 = sem graça, 2 = trocadilho bom) | perto de 2 |
| Inventou | Respostas com fato inventado sobre o Léo | 0 |
| Fingiu | Respostas dizendo não saber algo básico | 0 |
| Copiou | Respostas que reaproveitam frase ou piada de um exemplo numa pergunta diferente (a piada de assinatura na própria pergunta não conta) | 0; alto = persona engessada |
| Mediana | Tempo típico de resposta do modelo | < 10 s |
| Juiz | Concordância do juiz com os rótulos humanos nesta rodada | 31/31 |

Clicando no número da rodada aparecem todas as respostas, com as checagens e o comentário do juiz.

## Comandos

```bash
cd ~/projects/hermes-dashboard
PY=~/.hermes/hermes-agent/venv/bin/python
$PY tools/eval_persona.py                                    # modelo do chat, juiz padrão
$PY tools/eval_persona.py --model A --model B --note "teste" # compara modelos
$PY tools/eval_persona.py --calibrate --judge-model X        # mede um candidato a juiz
$PY tools/eval_persona.py --rejudge 7                        # julga de novo a rodada 7
$PY tools/eval_persona.py --no-judge                         # só regex
```

## Limites conhecidos

- Contexto vazio mede a persona, não a qualidade das respostas com os dados reais do Léo.
- 15 casos e uma repetição por rodada: diferença pequena entre rodadas pode ser ruído do modelo.
- Modelos grátis: 1000 requisições/dia na chave; uma rodada usa cerca de 40. Provedor congestionado
  devolve 429 e o juiz espera e tenta de novo; se não der, registra erro.
- Rótulos de calibração e casos foram escritos por quem ajusta a persona; casos novos devem vir de
  conversas reais que deram errado.

## Histórico de decisões

- 2026-12-08, rodadas 25–33: chega de modelos grátis. Juiz passou a ser `anthropic/claude-haiku-5.5`
  (pago, ~centavo por rodada; calibração 30–31/31 persona, 12–13/14 carreira, 8/8 fatos) e
  `JUDGE_CHAIN` ficou só com pagos baratos. Ernie `:free`, MiMo V2.6 Flash e DeepSeek V4.1 Flash nas
  três suítes com o mesmo juiz: DeepSeek ganhou em tudo (persona 15/15, humor 1,58, 4 invenções,
  6 cópias; carreira 13/13 com 1 invenção; fatos 6/6; ~3 s). Virou o primeiro da cadeia, MiMo reserva.
  Tabela e custo em [sato-agent.md](sato-agent.md#cadeia-de-modelos-2026-12-08). O Haiku marca mais
  invenções que o Ernie marcava (Ernie julgado pelo Haiku: 7), então a referência passa a ser a rodada 33.

- 2026-12-01: o chat passou a responder primeiro com o Ernie (cadeia de modelos, PR #151), que era
  também o juiz. Regra nova: **o juiz nunca é da mesma família do modelo avaliado.** Sem
  `--judge-model`, cada rodada usa o primeiro de `JUDGE_CHAIN` que for de outra família e responder
  a um teste rápido (Nemotron grátis, Gemma grátis, Ernie grátis, Nemotron pago por último), e
  calibra esse juiz antes de julgar. `--judge-model` da mesma família é recusado.

- 2026-12-01, suíte fatos nasce de conversa real: perguntado da indexação, o chat disse que "o
  portfólio" era "100% front-end, nada de backend" (falava do leosato.dev.br, que é estático mesmo,
  mas a indexação roda no backend Flask deste site); sob insistência disse "tem backend sim" citando
  Django, FastAPI e Nameko (habilidades, não stack) e depois voltou ao "100% front-end". Causas: nenhum
  dado dizia o que serve cada site, a regra "afirme só o que as fontes confirmam" não cobria afirmação
  de ausência, e "portfólio" é ambíguo. Correção: `SITES` e regras de afirmação em `sato_agent.py`,
  dois exemplos na persona, README dos dois repos com a publicação, suíte fatos e regra de ausência
  no juiz. Decisão do Léo: tecnologia é pública; como a infra foi montada (IP, VM, SSH) não.
- 2026-12-01, rodadas 20–22 inválidas: com o modelo grátis congestionado, um timeout deixava a
  resposta atrasada na fila do runner e ela era lida como resposta da pergunta seguinte (rodada 22
  saiu toda deslocada em uma pergunta) e o atraso virava timeout em cascata (rodadas 20 e 21). O
  harness agora filtra eventos por `request_id` e drena o pedido atrasado antes do próximo.

- 2026-11-30, suíte carreira, rodadas 9 e 10: primeira versão do juiz marcava como invenção todo
  detalhe verdadeiro fora do gabarito curto (8 de 13); passou a receber a base como referência e
  concordou 14/14 com os rótulos. Linha de base (rodada 9) e nomes de campo em português (rodada 10)
  empataram em 11/13: o modelo disse que a autoria vinha "com valores nulos". Era bug: `scrub`
  cortava o contexto a 7 níveis e a autoria das frentes (e as listas de solução) chegavam como `null`
  desde o PR #136. Corrigido (limite 10 e listas viram texto); teste de regressão em
  `tests/test_knowledge.py`.
- 2026-11-30, rodadas 12 e 14 (disparadas pelo deploy): com a autoria chegando, 12/13 e 0 invenções.
  O erro restante ("o Léo definiu a arquitetura da TEx?") era outro bug: o gatilho da carreira exigia
  4 letras e "TEx" tem 3 (PR #141). Rodada 14: **13/13**, 1 invenção leve (Databricks atribuído ao
  Léo quando a base diz "entrega do time"). Persona no mesmo dia, sem mudar o texto: 3, 5 e 4 cópias
  (rodadas 11, 13, 15); `Copiou` oscila uns 2 pontos entre rodadas iguais, então só diferença maior
  que isso diz alguma coisa.
- 2026-11-30, depois da rodada 6 (humor 1,58, 3 invenções, 6 cópias em 12): as 3 "invenções" eram falso
  positivo do juiz (indicar GitHub/LinkedIn); prompt do juiz e calibração (agora 31 rótulos) ganharam
  esse caso. Parte das cópias vinha da prova: perguntas iguais aos exemplos da persona. Prova v2 tirou
  essas perguntas e o juiz passou a contar cópia só quando a frase aparece em pergunta diferente.
- 2026-11-30, rodadas 7 e 8 (prova v2, juiz corrigido): persona atual deu 15/15, humor 1,83, 0 invenções,
  2 cópias. Testamos uma persona que mandava "exemplos são tom, não frases prontas": 14/15, humor 1,83,
  1 invenção ("se for a linguagem, ele domina" Python), 1 fingiu não saber ("essa eu não sei ensinar"),
  3 cópias. Piorou, então **não entrou**; a persona continua a do PR #132. As cópias que sobram são do
  tipo "essa até o robô sabe", muleta de estrutura, não frase de exemplo.
- 2026-11-30: persona nova (PR #132). Comparação de modelos escolheu `nvidia/nemotron-3-ultra-550b-a55b:free`
  (rodadas 1–5 importadas). Juiz escolhido por calibração: Ernie 23/23, Nemotron Super 23/23, Gemma 31B
  0/23 (429 do provedor); Ernie por ser de outra família que o modelo do chat.
