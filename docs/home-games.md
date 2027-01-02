# Minigames da home

Cada cenário da home ganha um minigame, com ranking público
([ADR 0024](adr/0024-rankings-dos-minigames-publicos.md)):

| Cenário | Jogo | Estado |
|---|---|---|
| Floresta | Tiro ao alvo (`static/js/game-archery.js`) | Pronto, fora da cena por enquanto (`RANGE_OPEN`, em `home-forest.js`) |
| Laboratório | Teste de combate (`static/js/game-combat.js`) | Pronto |
| Casa | Código-Fonte, história com escolhas no livro (`static/js/game-story.js`) | Pronto |

A home mostra só a casa ([ADR 0056](adr/0056-so-a-casa-e-um-mar-vivo.md)), então hoje só o Código-Fonte é jogável. Os
outros dois seguem no código e nos testes, junto com os cenários deles.

## Como funciona

- **Entrada**: só dentro da cena. A barra do chat tem apenas o botão de explorar; o objeto que abre
  o jogo (toco com o arco, console vermelho do lab, computador da casa) não tem seta nem marcador
  em cima, e perto dele `E`/toque abre o diálogo.
- **Diálogo**: duas linhas de resumo, de propósito misteriosas, nome e ranking. Os controles aparecem
  como dica durante o jogo.
- **Modo jogo**: explorando ou jogando, `#home` não deixa selecionar texto nem abrir menus de toque,
  e o pinça/duplo toque do navegador não dão zoom na página (`touch-action:none`, `gesturestart`).
- **Câmera ao explorar** (`home-navigation.js`): começa mais afastada (`ZOOM.start`) e a roda do
  mouse ou a pinça com dois dedos aproximam e afastam. Obstáculos baixos (`low`: toco, console) não
  puxam a câmera para perto, então a vista de frente mantém o enquadramento.
- **Cena** (`home-scene.js`): `startGame(kind, hooks)` cria o jogo, que assume o robô, a câmera e uma
  camada de entrada (`#game-layer`); `stopGame()` devolve tudo. Portal, exploração, imitação e
  reações ficam bloqueados durante o jogo.
- **Cutscenes em plano sequência** (`game-cutscene.js`): a entrada e a saída de cada jogo são um só
  movimento de câmera, sem corte. `startGame` passa ao jogo a vista e a posição do robô de onde o
  visitante estava (`entry`); o jogo anima a partir dali (`intro`, em segundos) e, ao sair, `leave()`
  devolve quanto dura a volta. Enquanto isso `#game-layer[data-cutscene]` esconde HUD e controles e
  `#home[data-game-leaving]` mantém a página em modo jogo. Arco: o robô vai até o toco, pega o arco,
  encaixa a flecha e caminha até a marca; na saída devolve o arco ao toco. Combate: o robô ergue o
  braço e a espada cresce juntando faíscas até um clarão; na saída ela se recolhe. Código-Fonte: o
  robô aperta o botão vermelho e a câmera passa por cima do ombro até a tela; na saída o CRT desliga
  (linha, ponto) e a câmera recua. Com `prefers-reduced-motion` nada disso roda e o jogo abre direto.
- **Página** (`home-games.js`): diálogo com nome e ranking, HUD de cada jogo (`data-for`), contagem
  regressiva, faixa de onda e pontos que saltam. Nome e token ficam em `localStorage` (`sato-games-player`).
- **Servidor** (`hermes_dashboard/games.py`): `POST /api/games/player`, `POST /api/games/<jogo>/runs`,
  `POST /api/games/<jogo>/scores`, `GET /api/games/<jogo>/leaderboard`. Limites em `games.GAMES`.

## Tiro ao alvo

- O robô fica parado no estande, virado para as moitas; a câmera fica sobre o ombro do lado do arco.
- Rodada de 60 s depois de 3 s de contagem, no relógio de parede (frames lentos não esticam a rodada).
- Alvos: sobem atrás de uma moita e ficam parados (`pop`), deslizam atrás da cerca viva (`move`) ou
  saem de trás de um tronco (`peek`). Até 2, 3 e depois 4 ao mesmo tempo, cada vez mais rápidos.
- Pontos por anel (10/7/5/3 × 10), × 1,5 para `peek`, × 2 para `move`, e +25% por acerto seguido
  até +100%. Errar zera a sequência.
- Controles: mouse e toque iguais. Segura no ponto onde quer acertar: enquanto o robô puxa a corda
  (0,9 s até a puxada cheia), a mira e o trajeto pontilhado da flecha sobem de um pouco abaixo até
  esse ponto; soltar atira. Mexer o ponteiro segurando só move o ponto, nunca muda a puxada.
  Teclado: setas/WASD movem a mira, Espaço segura e solta. Puxada mínima de 15%.
- A flecha cai exatamente onde a mira está ao soltar: o ângulo de lançamento compensa a gravidade, e
  a puxada só deixa o voo mais rápido e reto.
- Durante o jogo a neblina da floresta fica mais leve para os alvos distantes serem legíveis.

## Teste de combate

- O braço direito vira espada (o mesmo braço-remo, esticado e afinado) com empunhadura: guarda,
  cabo, pomo e uma gema azul onde a lâmina sai do corpo. O esquerdo fica de guarda.
  Câmera alta atrás do robô, sob o teto, seguindo-o pela sala.
- Ondas: robôs pretos de olhos vermelhos são marcados no chão, caem do teto e cercam o jogador. Cada
  onda (`waveRules`) traz mais robôs, com mais vida, mais rápidos e com preparo de soco mais curto;
  no máximo 8 na sala e de 1 a 3 atacando ao mesmo tempo (os outros esperam em roda).
- Soco: os olhos arregalam e o punho recua (preparo), depois o robô avança. Acerto tira vida, joga o
  jogador para trás girando e deixa 0,7 s de invulnerabilidade.
- Espada: combo de três golpes (o terceiro gira 360° e vale o dobro), mira suave no robô mais
  próximo, rastro azul na lâmina, faíscas e uma pausa curta no impacto. Acertos empurram e fazem o
  robô cambalear; o último o derruba como boneco de pano, até deitar no chão e sumir.
- Golpe giratório: segurar o ataque por 0,8 s carrega (a lâmina brilha, o anel do botão enche); ao
  soltar, a espada gira 2,3 voltas e acerta todos em volta, com alcance maior e dano 3.
- Esquiva: arrancada curta com imagens residuais azuis, atravessa socos (invulnerável) e cancela o
  golpe em curso. Recarga de 0,55 s.
- Pontos: 100 × onda por robô, +5% por acerto do combo (até +100%); onda concluída vale 250 × onda,
  em dobro sem levar dano, e devolve 20 de vida. A partida acaba quando a vida zera.
- Controles: WASD/setas, J/clique/Espaço ataca (segurar carrega o giro), Shift/K/botão direito
  esquiva. No toque, arrastar na metade esquerda anda; o botão da espada é um analógico: arrastar
  mira o golpe (trava só num robô perto da direção), soltar ataca e segurar até carregar gira.
- No servidor a partida vale de 10 s a 1 h, com até 3000 pontos por segundo jogado.

## Código-Fonte (história do livro)

- Abrir o livro liga um computador de 8 bits desenhado em código: canvas de 256×192 ampliado com
  pixels nítidos, borda colorida e paleta de 15 cores no estilo dos micros dos anos 80. Nada de
  imagem, fonte ou personagem de outro jogo: fonte 5×7 própria, cenas e robô de 16×16 em pixel art
  procedural.
- Fluxo: tela de carga com listras na borda, tela de título (começar, coleção de finais, liga/desliga
  o tempo), cenas com texto digitado letra a letra com bipes e duas escolhas. A escolha em destaque
  ganha contorno branco; com o tempo ligado, uma barra de 10 s encolhe e escolhe a destacada ao zerar.
  Sob movimento reduzido o texto aparece inteiro, sem tremida, e o tempo começa desligado.
- Roteiro (`static/js/story-script.js`, em português e inglês): 8 finais, 5 ruins (FIM com estática e
  tremida), 2 bons e 1 verdadeiro (FINAL). Num final dá para voltar à última escolha ou recomeçar;
  em "Produção em chamas", "Defender o lab" leva ao laboratório e abre o teste de combate (a opção só
  aparece quando a página passa `defend`; com a casa como único cenário ela fica escondida).
- O robô 3D fica de pé diante do livro, muda a expressão a cada cena e vira para a câmera quando
  fala com quem está do outro lado da tela.
- Controles: setas/WASD e Enter (ou 1 e 2), mouse e toque. As duas escolhas são botões grandes sob
  a tela, vermelho à esquerda e azul à direita; os outros menus são botões sobre as linhas do canvas.
  Uma região `aria-live` lê o texto e as escolhas.
- Ranking: cada final alcançado é postado (pontuação = número do final) e o ranking conta finais
  diferentes por nome. A coleção local fica em `localStorage` (`sato-story-endings`).

## Vôlei na praia (jogado a pé)

- Na praia ao lado da casa, no fim da trilha que sai da estrada, um robô criança espera ao lado da rede. Perto dele, o botão da mão (ou E) começa a conversa.
- Não deixar a bola cair: um anel na areia mostra onde ela desce. Rebate-se com a mão, o soco, E ou J. O contador mostra as
  seguidas e o recorde da visita (`sato-volley-best`, em `sessionStorage`).
- Sai-se pelo X do contador, por Esc ou andando para longe da quadra.
- Regras em `static/js/volley.js`, a partida em `home-volley.js`, falas em `scene-talk.js`, contador em `volley-hud.js`,
  desenho da quadra e da criança em `quadra-volei.js` e `npc-crianca.js`.

## Almofadas e livros soltos

- No chão da casa: pegar, carregar e arremessar com o botão da mão ou E; esbarrar ou socar empurra (`loose-body.js`,
  `home-things.js`; o desenho é de `props-casa.js`).
- Cada pegada, arremesso, queda e rebatida avisa o som (`thing-sound.js`) por `onMove`, com a força e o lugar.

## Túnel, santuário e mirante

- No fim da estrada, o botão da mão (ou E) abre e fecha a porta do túnel. De dentro ela não se fecha.
- No fundo do santuário há uma passagem preta. Chegar perto abre a pergunta; "Não" deixa ficar, e o botão pergunta de novo.
  "Sim" leva ao mirante, e a mesma passagem, no muro vermelho, traz de volta.
- `home-tunnel.js` (porta, chão, paredes, câmera), `home-passage.js` (a pergunta) e `home-crossing.js` (escuro, troca e
  afastamento da câmera); os lugares são `santuario.js` e `mirante.js`.

## Testes

- `tests/tunnel.test.mjs`: porta, paredes, pergunta e travessia, também quando o outro lado não carrega. O caminho inteiro
  no navegador está em `tests/browser/home-exploration.spec.cjs`.

- `tests/volley.test.mjs`, `tests/loose-body.test.mjs` e `tests/camera-arm.test.mjs`: regras do vôlei, física das coisas
  soltas e distância da câmera.

- `tests/test_games.py`: dono do nome, partida única, tempos e pontuações impossíveis, limite por IP.
- `tests/browser/home-archery.spec.cjs`: entrada pelo toco (seta some no jogo), acerto real com pontuação,
  envio ao ranking, mouse/teclado/toque e saída.
- `tests/game-cutscene.test.mjs`: trilha de câmera sem saltos, fim exato na vista do jogo, view offset
  do palco e deslize do robô. `home-archery.spec.cjs` também roda a entrada e a saída com movimento.
- `tests/game-combat.test.mjs`: regras das ondas e pontuação.
- `tests/browser/home-combat.spec.cjs`: espada e combo derrubando robôs (boneco de pano até o chão),
  dano, derrota e ranking, esquiva atravessando soco, analógico de ataque (mira e giro carregado),
  empunhadura, ondas e entrada pelo console.
- `tests/story-script.test.mjs`: todos os finais alcançáveis, saídas válidas, textos que cabem na tela
  e na fonte de pixels.
- `tests/browser/home-story.spec.cjs`: boot, título, texto digitado, escolhas por teclado/mouse,
  botões vermelho/azul, finais postados no ranking, voltar à última escolha, tempo, "Defender o lab"
  e celular.
- `tests/browser/home-exploration.spec.cjs`: enquadramento da floresta, câmera mais afastada ao
  explorar, zoom pela roda e pela pinça, e o modo jogo sem seleção de texto.
