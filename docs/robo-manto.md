# O robô de manto e a chegada pelo tubo

O robô da home é a bola branca de viseira com LEDs (`static/js/companion-bot.js`) vestida com um
manto marrom rasgado, que é tecido de verdade: cai, balança, arrasta quando ele anda e se ajeita
quando ele para. A decisão e os limites estão no [ADR 0032](adr/0032-manto-do-robo-simulado-no-navegador.md).

## O manto: forma no Blender, física no navegador

`tools/blender/build_companion_cloak.py` modela, sem abrir a janela, quatro peças nas coordenadas
do robô (x para a direita, y para cima, z para a câmera, centro da bola a 1,2 m), seguindo a arte
conceitual do Léo:

- `cloak-robe`: uma grade só, da ponta do capuz até a barra. As linhas de cima envolvem a bola
  como um capuz largo, de ponta caída para a direita e abertura torta: a aba rasgada cobre o lado
  direito da viseira. Acima da abertura as duas bordas são uma costura só, e todas as colunas se
  encontram num ponto na ponta, então o capuz é inteiro, sem fenda nem furo. O resto desce
  fechado, com pregas, até a barra recortada, um pouco acima do chão, para o robô não ficar pesado.
- `cloak-cowl`: a gola em camadas, um rolo de pano embolado em volta do pescoço.
- `cloak-cape`: a capinha curta e esfarrapada, mais baixa nos ombros.
- `cloak-tie`: só o nó na frente da gola, um pouco à esquerda, fechando o manto, com o cordão
  entrando nas dobras dos dois lados e duas pontas com franjas; rígido.

O script também pinta o tecido (lã gasta com trama, sujeira e desgaste para a barra, remendos e
costuras à mão no capuz e no manto, a borda dobrada e mordida do capuz, a barra em tiras rasgadas,
furos e rasgos pequenos espalhados, tudo no alfa) e grava em cada vértice `_PIN`: o quanto ele volta para a forma vestida a cada passo
(a borda da abertura e o pescoço firmes, o resto do capuz mole e a túnica quase solta, pendurada).

`npm run build:companion-cloak` roda o Blender e comprime o resultado em
`static/models/companion/cloak.glb` (meshopt, WebP). Com `-- --preview` ele também renderiza o
robô vestido em `tools/blender/out/cloak-preview.png`.

`static/js/companion-cloak.js` transforma cada vértice da túnica e da capinha em partícula e monta
as molas pelos triângulos (arestas, mais uma mola mais mole entre os vértices opostos de dois
triângulos vizinhos, e "zíperes" onde duas bordas se tocam). Cópias de um mesmo vértice (uma
costura, a ponta do capuz) viram uma partícula só e dividem a normal, então a costura não aparece.
Com o manto vestido, cada partícula solta fica presa por uma "amarra" ao ponto firme mais perto
(pescoço, borda do rosto): balança à vontade, mas nunca se afasta dele mais do que no modelo, e a
túnica não estica com o próprio peso. O nó vai junto com a cabeça e só aparece com o manto vestido. Com o manto, os braços
descansam baixos, na frente, saindo debaixo da capinha (`dressForCloak` em `companion-bot.js`),
e o ócio deles fica na frente. Um corpo invisível sob a bola (só colisão, nada desenhado)
segura a túnica; pelos rasgos aparece só o avesso escuro do pano. As partes firmes do tecido (o
capuz) perdem o próprio balanço mais depressa, então acompanham a cabeça sem tremer. O brilho azul dentro do capuz vem dos LEDs (`face.power`), pintado
no shader do tecido, sem luz nova na cena.

## A chegada, cena por cena

`static/js/companion-spawn.js`, chamado por `home-scene.js` a cada quadro (o atributo
`data-arrival` do `#home-scene` diz a cena):

| Cena | Tempo | O que acontece | Som |
|---|---|---|---|
| `tube` | 0–1,4 s | o tubo de vidro desce desacelerando, assenta com um tranco leve e trava | whoosh, CLANK |
| `drop` | 1,4–3,6 s | a bola e os dois braços descem pelo vidro desde o alto do tubo, fora da tela; o tubo treme e os cospe, eles quicam e rolam; a bola para de frente, viseira apagada | THOOMP ×3, poc, toc |
| `cloak` | 3,6–5,3 s | o manto, que já vinha descendo pelo vidro desde o alto, sai pela boca e cobre tudo; o tubo sobe sem pressa | fwoosh, plop, zzzip |
| `rise` | 5,3–7,6 s | o monte dá um solavanco, a bola sobe por baixo do pano até o capuz encaixar, os braços saem pela frente | farfalhar, zumbido |
| `reveal` | 7,6–9,6 s | pausa com a barra balançando; os olhos acendem de uma vez | ZAP-BEEP, acorde |

Os sons são sintetizados em `home-audio.js`, como os outros do site. O navegador só deixa tocar
som depois do primeiro toque na página, então quem chega pela primeira vez vê a cena muda.

## Para conferir sem o Flask

`tools/spawn-stage.html` mostra só a chegada, com as luzes e a câmera da home, num servidor
estático na raiz do repositório (ou numa cópia estática da branch). O botão repete a cena; o
primeiro toque liga o som.
