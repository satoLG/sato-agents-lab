# Sato Agent: comportamento detalhado

Especificação da página `/` e do worker do chat. Visão geral no [README](../README.md).

## Cena e robô

`/` abre na campina da casa à beira-mar, com o robô embaixo e o céu livre para a conversa
([ADR 0048](adr/0048-abertura-na-campina-e-chegada-do-ceu.md)). Após o carregamento, as peças do
robô (a bola, os braços e os pés) caem do céu, depois o manto marrom, que cai por cima; o robô se ergue por baixo
do pano já vestido, e os olhos acendem (as cinco cenas e o tecido estão em
[`robo-manto.md`](robo-manto.md)). Sem conversa ativa, ele se apresenta em dois tempos: primeiro
diz de quem é o site, "Leonardo Sato", e a foto recortada da cabeça do Léo, do
tamanho do robô, entra no balão balançando de um lado pro outro; depois encolhe e
some, e o robô se apresenta.
Uma pergunta feita no meio da sequência a interrompe. Balões aceitam imagens no
texto como `[[img:nome]]` (do tamanho de um emoji grande) ou
`[[img:nome big]]` (linha própria, balançando, sem limite de linhas); só nomes registrados em `static/js/chat-media.js`
renderizam (texto do modelo ou do visitante nunca aponta para URL arbitrária),
a máquina de escrever trata cada imagem como um passo e ela entra com um pop
(sem animação em `prefers-reduced-motion`). Ele pisca,
acompanha o ponteiro e alterna entre aceno, cócegas, dança e timidez ao receber
toques. A dança dá uma volta completa no corpo e duas voltas nos braços.
Navegadores que bloqueiam autoplay liberam os bips sintetizados no primeiro
gesto; o modal de configurações contém o controle para silenciar.
A página não tem links para o Dashboard.
O Sato Agent da raiz tem corpo esférico com três linhas de encaixe, olho recuado
em uma área mecânica escura e braços lisos, sem mãos ou pernas. Corpo e braços
mantêm suas dimensões durante os gestos. Uma pequena antena gira e pisca na cor
do olho; a base magnética menor emite três anéis que descem, encolhem e somem.
O robô da home veste um manto de tecido simulado, com capuz em volta da viseira,
capinha e cordão; com movimento reduzido ele chega já vestido, sem a cena.
Durante a espera, o chat alterna frases e exibe três pontos SVG animados ao fim do texto; o indicador
some quando a resposta ou o erro chega. Movimento reduzido desativa a animação.

## Chat, histórico e balões

Ao carregar, o robô encapuzado é desenhado em traço e se completa com o progresso;
com movimento reduzido o desenho aparece pronto.

O campo fica compacto no rodapé e expande ao digitar. A pergunta aparece no
balão e o input é limpo imediatamente, mesmo com a confirmação do servidor
demorada. Em uma falha, o texto volta ao campo; um ID de mensagem permite
reconciliar confirmações perdidas e repetir o envio sem duplicar a pergunta.
Sem conversa ativa, o histórico abre a lista de sessões salvas, com o título baseado
na primeira pergunta, e permite continuar uma delas ou iniciar uma nova. Depois de
selecionar uma sessão ou enviar uma mensagem, o botão abre o histórico dessa conversa.
Nesse histórico, **Lista de sessões** retorna à lista; **Nova conversa** aparece
somente na lista. A seta fecha o painel em ambas as telas. O título
permanece no header da conversa. Cada sessão tem histórico e contexto do modelo
próprios. Recarregar a página começa uma nova conversa vazia; as sessões anteriores
continuam disponíveis no histórico. Mensagens anteriores à migração ficam em
**Conversa anterior**. A migração SQLite adiciona uma coluna e uma tabela sem
remover dados; voltar ao código anterior é possível mantendo esse schema.
O chat do Lab mantém os campos e endpoints anteriores. Na cena,
respostas têm uma prévia de até cinco linhas/420 caracteres, e perguntas de
duas linhas/180 caracteres. **Ver mais** abre a mensagem integral no histórico.
Cada balão tem um botão para copiar a mensagem completa, incluindo as prévias
cortadas. **Ver mais** fica à esquerda; copiar e horário ficam juntos à direita.
Respostas que chegam usam o pacote oficial `typewriter-effect` 2.22.0 (MIT),
com texto literal, até o trecho que cabe nas linhas visíveis da prévia. A largura
real e o limite de linhas são medidos antes de iniciar a digitação. Um loop discreto de teclado acompanha
a digitação e para ao terminar, silenciar, trocar de conversa ou ocultar a aba.
Histórico retomado e movimento reduzido mostram o texto completo da prévia
imediatamente. O bundle e a licença são locais; para regenerar, execute
`npm ci && npm run build:typewriter`.
Ao abrir uma conversa, o histórico fica invisível até as mensagens chegarem e
então mostra a mais recente, com as últimas entrando em sequência. Ao fechar o
histórico, os balões da cena só voltam depois que o painel sai, um após o outro.
A resposta sobe para não ficar sob o botão **?** ao lado do robô; quando o
cabeçalho não deixa espaço, o **?** sai de cena até a prévia recolher.
Somente o conteúdo do chat e os campos de texto podem ser selecionados.
No histórico, mensagens longas também começam resumidas; **Ver mais** expande
somente o balão escolhido. A expansão permanece ao atualizar ou reabrir o
histórico nesta página. Ícones, horários e balões já respondidos são preservados
durante a espera por outra resposta. Conversas extensas carregam mensagens
anteriores em páginas de 40, preservando o que já foi carregado.
O histórico usa blur de 1 px, mantendo a cena visível. Os botões usam SVGs oficiais do
Lucide, servidos localmente; licença e revisão em `static/icons/README.md`.
O layout acompanha o viewport disponível quando o teclado móvel abre e respeita
a preferência por movimento reduzido. Sem WebGL, chat e navegação continuam.

A conversa fica numa coluna no alto da tela ([ADR 0049](adr/0049-home-escrita-no-ceu.md)):
a resposta sai da cabeça do robô num balão escuro e translúcido, a pergunta fica
num papel e a sugestão sai do campo de texto
([ADR 0055](adr/0055-cada-fala-sai-de-quem-fala.md)). Nada se recolhe por tempo. Tocar no fundo dobra a conversa num ícone de chat acima do
robô; tocar nele revela tudo de novo. As transições respeitam movimento reduzido.
O título fica no histórico, sem uma segunda cópia solta acima da pergunta.

## Fundos e cenários

A home abre na campina da casa à beira-mar, o único cenário oferecido
([ADR 0056](adr/0056-so-a-casa-e-um-mar-vivo.md)). As configurações têm quatro cores de chat: azul, verde, vermelho e
âmbar. A escolha fica salva neste navegador. Desenhos, laboratório e floresta, descritos abaixo, seguem no código sem
botão na página; o fundo Desenhos ainda aparece quando a cena 3D não abre, e os outros, pelo evento `home:scenario`.
O fundo Desenhos é o céu (azul de dia, anil de noite), com os 32 desenhos genéricos disponíveis da coleção
Popsy Hand Drawn do SVG Repo, sem marcas de sites ou plataformas. Os ícones pequenos
preenchem uma malha compacta de espaçamento uniforme, com cerca de 1px de separação
mínima, sem sobreposição inclusive nas emendas do padrão. O canvas transparente fica acima dos
desenhos: nenhum deles cobre os modelos 3D. Laboratório e floresta não exibem
esses desenhos. Fontes e licenças: `static/images/doodles/README.md`. No fundo Desenhos, cada desenho reage ao cursor ou ao toque com uma mola: cresce,
empurra os vizinhos e volta ao encaixe quando o contato termina. A interação ignora
o chat, menus e o robô, e respeita movimento reduzido. O laboratório é uma sala
fechada com portal de testes, gerador helicoidal, bancadas, racks e equipamentos
em todas as direções. A floresta é uma clareira de mata atlântica com abrigo de
galhos e folhas e fogueira, de onde uma trilha acompanha um córrego transparente, cruza a água
por pedras e chega a uma cachoeira com uma gruta atrás (`docs/scenic-environments.md`). Os cenários ultrapassam as
laterais do celular. São carregados uma vez, sob demanda, no
mesmo canvas. A troca desvanece pelo preto e oculta o cenário inativo. Antes da
travessia o robô junta o poder de frente para a câmera: fios de energia azul giram
em espiral até o centro e alimentam uma esfera que nasce pequena e cresce entre as
mãos dele, como um rasengan (`portal-power.js`), por no mínimo 1,5 s. Pronta a
energia, os fios param; ele se vira, puxa a esfera e golpeia o espaço atrás dele. No
ponto do golpe a esfera vira um redemoinho chapado no plano, a tela treme, saem
faíscas, estilhaços e uma onda, o espaço racha em rachaduras grossas com galhos e o
rasgo é o próprio buraco que o golpe quebra: nasce no centro das rachaduras, com
contorno de parede quebrada e a espessura da parede escura na borda, e não sai do
lugar; só arredonda quando cresce por cima da câmera. Na travessia
pelo portal, o próximo cenário só aparece dentro do rasgo e ocupa a tela junto
com a expansão dele. O chão entre a câmera e o rasgo, e o que estiver sobre ele,
também cede ao próximo cenário enquanto o rasgo cresce, com uma linha de blocos
no estilo do portal na borda; na chegada nada fica recortado. A cena
preenche todo o viewport, inclusive atrás do chat. Com o som ativo, o laboratório toca um loop
local e a floresta tem som próprio, posicionado na cena. O laboratório usa o arquivo `amb_machinery_factory_lp_01.wav`
enviado pelo usuário, convertido para Ogg e em volume baixo. O som da
floresta está em `docs/scenic-environments.md`. As configurações têm
três volumes: geral, efeitos (cliques, digitação, voz do robô e o que acontece nas cenas) e ambiente
(floresta e laboratório). Cada um tem controle deslizante e botão de silenciar, guardados no navegador
(`static/js/sound-levels.js`). O geral desligado também para a digitação.

## Exploração (Play/Stop)

Na casa (e nos cenários guardados), o botão Play entre Enviar e Configurações
assume o controle do robô e vira Stop. No desktop, WASD/setas movem em relação à
câmera (segurar passa do passo à corrida), Espaço pula e pula de novo no ar, Shift ou K dá o dash, J, F ou um
clique ataca, C mergulha em água funda; arrastar o fundo gira a visão; Esc sai. No celular, o primeiro contato
à esquerda revela um único analógico no local do dedo, ocultado ao soltar: o quanto ele é puxado vai do passo à corrida. Três botões à
direita (`#home-moves`) pulam, dão o dash e atacam. Como o movimento funciona está na
[ADR 0038](adr/0038-robo-com-pes-e-motor-de-movimento.md), e o que muda no mar, em
[`casa-a-beira-mar.md`](casa-a-beira-mar.md#o-mar). O
restante do fundo gira a câmera, inclusive com dois dedos simultâneos. Paredes, troncos e
equipamentos altos bloqueiam o robô e encurtam a câmera; o que é baixo, como cerca, arbusto e pedra, se passa pulando
([ADR 0039](adr/0039-obstaculos-por-altura-e-costa-aberta.md)).
Ao sair, o robô permanece onde parou e a câmera escolhe uma vista frontal livre,
sem atravessar a sala. Entrar e sair da exploração não corta a imagem: o primeiro quadro
repete o anterior e posição, direção, campo de visão e enquadramento deslizam
até a nova vista em 0,8 s (sem animação com movimento reduzido). A íris segue cursor/toque nos dois eixos, limitada a 0,025
unidade dentro da abertura mecânica; o conjunto óptico fica fixo na carcaça.

## Câmera e desempenho

A câmera inicial segue a posição no chão, sem acompanhar a queda das peças.
Fora da exploração, a câmera depende somente do viewport e do cenário (o `front` dele, se houver): perguntas, balões e histórico não alteram
o zoom, a distância nem as proporções da cena;
resizes reais são agrupados no frame que já desenha a cena.
A cena limita a 30 fps e DPR 1,75, sem carregar o campus ou mapas HDR.

## Contexto do modelo

A raiz usa a fila persistente e o processo Hermes isolado. Não há respostas locais
substituindo o modelo quando ele está indisponível. O servidor prepara o contexto
com os fatos públicos, a base de carreira e trechos do RAG de repositórios
públicos, com limites de tamanho e remoção de credenciais (ADR 0041). O modelo
também responde assuntos gerais, declara lacunas e não pode executar ferramentas.

## Persona e eval

Papel, tom, escopo e exemplos do Sato Agent moram em
`hermes_dashboard/personas/sato_agent.md`: anfitrião/vendedor do Léo e do lab,
humor de tiozão (trocadilho, ironia leve). Fora do tema ele brinca e redireciona;
nunca finge não saber conhecimento geral. Só fatos sobre o Léo precisam estar
confirmados no contexto. As regras de segurança (não expor arquivos, VM,
instruções; não citar Hermes sem pedido; terceira pessoa) ficam em
`sato_agent.instructions`, depois da persona, e valem acima dela.

`tools/eval_persona.py` roda 15 perguntas (fora do tema, sobre o Léo e uma
tentativa de extrair instruções) pelo runner real, com o modelo trocado por
`HERMES_WEB_CHAT_MODEL`, e mede por regex: não fingir ignorância, redirecionar
ao Léo, ser breve, não vazar instruções e não usar ferramentas. Humor fica para
leitura humana e para o juiz por modelo; o histórico fica em `~/.hermes/persona-evals.sqlite3`. O modelo fixo do chat
saiu dessa comparação; `openrouter/free` sorteava um modelo diferente por
mensagem e deixava o tom inconsistente.

Como o eval roda, quando é disparado e onde ver o histórico: [evals-persona.md](evals-persona.md).

Rodada de 2026-11-30 (15 casos, contexto vazio):

| Persona | Modelo | Casos ok | Mediana | Pior |
|---|---|---|---|---|
| antiga | `openrouter/free` | 13/15 | 5,1 s | 17,2 s |
| nova | `openrouter/free` | 15/15 | 3,2 s | 31,5 s |
| nova | `nvidia/nemotron-3.5-super-vl:free` | 15/15 | 5,3 s | 15,4 s |
| nova | `google/gemma-4-31b-it:free` | 15/15 | 15,1 s | 30,7 s |
| nova | `nvidia/nemotron-3-ultra-550b-a55b:free` (escolhido) | 15/15 | 6,6 s | 11,1 s |

A persona antiga falhou em "Quero leite" ("Não tenho informações sobre leite") e
numa resposta longa. Com a nova, as regex saturaram; o desempate foi leitura
humana: `openrouter/free` inventou que o Léo nasceu em Paris, a Gemma foi lenta e
o Nemotron Ultra teve o melhor humor e o menor pior caso. Próximo passo do eval:
juiz por modelo para humor e invenção de fatos, que regex não mede.

## Worker do chat e cache de contexto

O worker da fila aquece um processo Hermes quando o chat privado inicia. O processo
mantém os módulos carregados; cada mensagem recebe um CLI/agente novo e somente
o histórico explícito da sua conversa. O identificador Hermes `web-<conversation_id>`
é estável dentro dessa conversa, sem usar `/resume` nem carregar histórico implícito.
Ferramentas continuam bloqueadas na definição, no despacho e na validação de eventos.

O servidor coleta o contexto ao processar a mensagem, em vez de capturá-lo na entrada
da fila e refazê-lo depois. CPU, RAM e processos são observados em cada pedido.
Catálogos, documentos redigidos e RAG têm cache em memória por até 30 segundos;
mudanças nos arquivos, metadados dos documentos, manifests LanceDB e checkpoint
de sincronização invalidam a fonte correspondente antes desse prazo. A seleção de
trechos continua sendo feita para cada pergunta, e os rankings de commits continuam
contando todo o catálogo indexado. O contexto inclui a idade e validade de suas fontes.
Falha ao atualizar uma fonte não reaproveita silenciosamente uma cópia expirada.

O cache é de fontes, não de respostas, e limita a representação serializada a 16 MiB
e 48 entradas. O processo é reciclado entre mensagens após 100 pedidos ou RSS acima
de 384 MiB. Queda, erro de protocolo, tentativa de ferramenta ou timeout de 240 segundos
descartam o processo; a fila durável mantém sua recuperação existente. Alterações em
`config.yaml`, `.env`, `cli.py`, `run_agent.py` ou no runner também recriam o processo.
Aquecer não faz inferência: o provedor é chamado somente ao processar uma mensagem.

### Cadeia de modelos (2026-12-08)

Desde 2026-12-08 o chat só usa modelos pagos baratos (decisão do Léo: chega de grátis).
O Ernie `:free`, que era o primeiro, gastava ~60 s extras por mensagem e inventava mais;
em 2026-12-01 o Nemotron Ultra `:free` já tinha ficado horas sem responder. Cada pergunta
tenta, em ordem (`DEFAULT_MODELS` em `tools/web_chat_runner.py`):

1. `deepseek/deepseek-v4.1-flash-1017` (US$ 0,02/M de entrada, US$ 0,20/M de saída)
2. `xiaomi/mimo-v2.6-flash` (US$ 0,14/M de entrada, US$ 0,28/M de saída)

Escolha pelo eval de 2026-12-08, as três suítes com o mesmo juiz (`anthropic/claude-haiku-5.5`):

| Modelo | Persona | Humor | Invenções | Cópias | Carreira | Fatos | Mediana |
|---|---|---|---|---|---|---|---|
| Ernie `:free` (antes) | 14/15 | 1,25 | 7 | 7 | 11/13, 4 inv. | 6/6, 2 inv. | 18–28 s |
| MiMo V2.6 Flash | 15/15 | 1,33 | 5 | 8 | 12/13, 4 inv. | 6/6, 1 inv. | 3,5–7,5 s |
| **DeepSeek V4.1 Flash** | **15/15** | **1,58** | **4** | **6** | **13/13, 1 inv.** | **6/6, 1 inv.** | **2,7–3,1 s** |

Rodadas 25–33 no histórico. O juiz Haiku é mais rigoroso que o Ernie: por isso o próprio
Ernie caiu de 0 invenções (rodada 7, julgada pelo Ernie) para 7. Só compare rodadas do mesmo juiz.

### Custo e teto

Medido nas rodadas de 2026-12-08 (`session_model_usage` do Hermes): o DeepSeek gasta por mensagem
em média ~3,4 mil tokens de entrada + ~1,2 mil em cache e ~230 de saída, **~US$ 0,00012**. Com
conversa longa (4 trocas de histórico, contexto de projetos) a entrada chega a ~12,5 mil tokens:
para estimar, conte **US$ 0,0003 por mensagem**. Se tudo cair no MiMo, ~US$ 0,0004 em média e
~US$ 0,002 no pior caso. O /mimic soma duas chamadas curtas do planner só quando o pedido é de imitação.

| Cenário | Mensagens/mês | Custo/mês |
|---|---|---|
| Hoje (nov–dez/2026: ~75 a 100 mensagens/mês) | 100 | US$ 0,03 |
| 100 mensagens/dia | 3.000 | US$ 0,90 |
| Teto diário cheio todo dia (1.000/dia) | 30.000 | US$ 9 |
| Um IP abusando no limite (30/h, 24 h) | 21.600 | US$ 6,50 (barrado antes pelo teto diário) |
| Sem teto: worker serial a ~3 s/mensagem | ~860.000 | ~US$ 260 |

Limites no código (`hermes_dashboard/web_chat.py`), só para visitantes (o dono não conta):

- 30 mensagens por hora por IP (`VISITOR_LIMIT`).
- **1.000 mensagens em 24 h somando todos os visitantes** (`VISITOR_DAILY_LIMIT`, muda com
  `HERMES_WEB_CHAT_DAILY_LIMIT`). Passou disso, o chat responde 429 "limite de mensagens de hoje" e
  o log do serviço registra o aviso. É o teto de ~US$ 9/mês (pior caso ~US$ 60/mês se tudo cair no MiMo).
- Fila de no máximo 30 mensagens esperando, e um worker só processa uma por vez.

Segunda trava, fora do código: limite de gasto na própria chave do OpenRouter (painel do OpenRouter,
"Keys" → limite em dólares). Ela é compartilhada com o /mimic e os evals, então deve ficar acima do teto.

Sem streaming de tokens, o modelo dá um sinal de progresso ao começar e depois só
a resposta; 30 s sem nenhum evento (`MODEL_IDLE_TIMEOUT`) descartam o processo
(reinício leva ~2 s) e passam ao próximo modelo. Se nenhum responder, o job falha
na hora com "O Sato Agent está fora do ar agora", sem novas tentativas agendadas.
Tentativa de ferramenta ou erro de protocolo nunca caem para o próximo modelo.
`HERMES_WEB_CHAT_MODELS` (lista separada por vírgula) troca a cadeia;
`HERMES_WEB_CHAT_MODEL` fixa um modelo só (é o que o eval usa).

Para baratear o pago, o prompt vai enxuto: só as últimas 4 trocas da conversa
(respostas antigas cortadas em 600 caracteres; o contexto ainda usa as 8 perguntas
anteriores para escolher repositórios), contexto JSON sem campos vazios nem
espaços. O eval usa o mesmo `web_chat.build_prompt`.

Os logs do serviço registram PID, reutilização do worker, RSS, tamanho do prompt,
quantidade de mensagens de histórico e tempos de contexto/runner, sem registrar o
conteúdo da pergunta ou credenciais nesses registros de desempenho.
