# Minigames da home

Cada cenário da home ganha um minigame, com ranking público
([ADR 0024](adr/0024-rankings-dos-minigames-publicos.md)):

| Cenário | Jogo | Estado |
|---|---|---|
| Floresta | Tiro ao alvo (`static/js/game-archery.js`) | Pronto |
| Laboratório | Teste de combate | Planejado |
| Padrão (quarto) | História com escolhas no livro | Planejado |

## Como funciona

- **Entrada**: o botão de alvo na barra do chat (só no cenário que tem jogo) ou, explorando,
  `E`/toque perto do toco com o arco.
- **Cena** (`home-scene.js`): `startGame(kind, hooks)` cria o jogo, que assume o robô, a câmera e uma
  camada de entrada (`#game-layer`); `stopGame()` devolve tudo. Portal, exploração, imitação e
  reações ficam bloqueados durante o jogo.
- **Página** (`home-games.js`): diálogo com nome e ranking, HUD, contagem regressiva e pontos que
  saltam do alvo. Nome e token ficam em `localStorage` (`sato-games-player`).
- **Servidor** (`hermes_dashboard/games.py`): `POST /api/games/player`, `POST /api/games/<jogo>/runs`,
  `POST /api/games/<jogo>/scores`, `GET /api/games/<jogo>/leaderboard`. Limites em `games.GAMES`.

## Tiro ao alvo

- O robô fica parado no estande, virado para as moitas; a câmera fica sobre o ombro do lado do arco.
- Rodada de 60 s depois de 3 s de contagem, no relógio de parede (frames lentos não esticam a rodada).
- Alvos: sobem atrás de uma moita e ficam parados (`pop`), deslizam atrás da cerca viva (`move`) ou
  saem de trás de um tronco (`peek`). Até 2, 3 e depois 4 ao mesmo tempo, cada vez mais rápidos.
- Pontos por anel (10/7/5/3 × 10), × 1,5 para `peek`, × 2 para `move`, e +25% por acerto seguido
  até +100%. Errar zera a sequência.
- Controles: mouse (mira no ponteiro, segura e solta), teclado (setas/WASD e Espaço), toque
  (arrasta para trás como estilingue e solta). Puxada mínima de 15%.
- A flecha vai para o ponto sob a mira: o ângulo de lançamento compensa a gravidade quando a puxada
  alcança; puxada fraca cai antes.
- Durante o jogo a neblina da floresta fica mais leve para os alvos distantes serem legíveis.

## Testes

- `tests/test_games.py`: dono do nome, partida única, tempos e pontuações impossíveis, limite por IP.
- `tests/browser/home-archery.spec.cjs`: entrada pelo botão e pelo toco, acerto real com pontuação,
  envio ao ranking, mouse/teclado/toque e saída.
