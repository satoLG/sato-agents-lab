# 0036. O robô com metade do tamanho: os cenários dobram em volta dele

- Status: Aceito
- Data: 2026-12-24

## Contexto

O robô parecia grande demais nos cenários. O Léo pediu metade do tamanho, com a tela inicial mostrando o
robô quase igual a antes, para que o tamanho dele só fique claro dentro da cena.

## Decisão

- O robô continua sendo a unidade do mundo. Quem muda é o cenário: `home-environments.js` mostra cada um
  com o dobro do tamanho (`SCENE_SCALE`, em `scene-scale.js`).
- Um cenário continua escrito nos próprios metros. A conversão acontece num lugar só: área de caminhada,
  altura do chão, objetos interativos, luzes, brilho do fogo e névoa.
- A câmera da tela inicial não muda, então o robô aparece do mesmo tamanho e o cenário, mais perto.
  Explorando, a câmera começa mais longe e o passo é mais rápido, para os caminhos não ficarem longos.

## Consequências

- Manto, tubo de chegada, portal, balões e combate seguem iguais, porque são feitos na medida do robô.
- Jogos presos a um móvel convertem os lugares dele com `inWorld`: o computador do quarto (a mesa ficou
  mais alta que o robô, que flutua até os botões) e o tiro ao alvo.
- Shader que usa metros do mundo precisa dividir pela escala de `modelMatrix`.

## Alternativas consideradas

- Encolher o robô: mexe na simulação do tecido, na chegada, no portal, no combate e nos balões.
- Refazer os modelos dos cenários maiores: o mesmo resultado, com arquivos e testes novos.

## Revisitar quando

Um cenário precisar de outra proporção, ou outro personagem dividir a cena com o robô.
