# 0024. Rankings dos minigames da home, públicos e sem conta

- Status: Aceito
- Data: 2026-12-05
- Complementa: [0010](0010-login-do-site-protege-dashboard-e-kanbagent.md) (lista pública) e
  [0016](0016-chat-da-home-aberto-a-visitantes.md) (limite por IP de visitantes)

## Contexto
Cada cenário da home ganha um minigame (arco e flecha na floresta, combate no laboratório,
história com escolhas no livro do quarto) e cada um tem ranking. Quem joga é visitante: não há
conta nem login. Ainda assim o ranking precisa de duas garantias: ninguém posta com o nome de
outro, e uma pontuação impossível não entra.

## Decisão
- **Rotas públicas** sob `/api/games/` (prefixo na lista do ADR 0010): `POST /player`,
  `POST /<jogo>/runs`, `POST /<jogo>/scores` e `GET /<jogo>/leaderboard`. Escrita só com JSON e
  `Origin` do próprio site.
- **Nome com dono**: o primeiro a escolher um nome (3 a 16 letras, números, espaço, `.`, `-`, `_`;
  comparado sem diferenciar maiúsculas) recebe um token aleatório, guardado no `localStorage`. O
  banco guarda só o hash do token (com o segredo da sessão). Sem o token o nome não posta.
- **Partida emitida pelo servidor**: o jogo pede uma partida ao começar; a pontuação só é aceita
  uma vez por partida, do mesmo IP, se a duração estiver dentro da faixa do jogo e a pontuação
  couber no teto por segundo de jogo e no teto absoluto (`games.GAMES`). Os detalhes (acertos,
  sequência) têm limites próprios.
- **Limite por IP** (hash do IP, como no ADR 0016): 10 nomes novos, 90 partidas e 90 pontuações
  por hora.
- **Banco próprio** `games.sqlite3` em `HERMES_HOME`, separado da fila do chat. O ranking mostra a
  melhor pontuação de cada nome; empate fica com quem chegou primeiro.
- **História por finais**: na história do livro a "pontuação" é o número do final alcançado (0 a 7),
  postado a cada final com uma partida nova. O ranking conta quantos finais *diferentes* cada nome
  descobriu; empate fica com quem completou essa contagem primeiro.

## Consequências
- Sem conta: quem limpa o navegador perde o token e o nome fica preso ao token antigo.
- Uma pontuação forjada dentro dos tetos ainda passa; o servidor não reexecuta o jogo. Para um
  ranking de vitrine, aceitável.
- Novo jogo = uma entrada em `games.GAMES` com seus limites. Detalhes em
  [docs/home-games.md](../home-games.md).

## Alternativas consideradas
- Exigir o login do site — fecharia o ranking para os visitantes, que são o público.
- Validar a partida reexecutando as entradas no servidor — custo alto para um ranking casual.
- Nome livre sem dono — qualquer um poderia postar como outro jogador.

## Revisitar quando
Pontuações forjadas aparecerem no topo, ou o ranking passar a valer algo além de diversão.
