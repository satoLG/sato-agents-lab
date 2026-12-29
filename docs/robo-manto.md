# O robô de manto e a chegada do céu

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
  entrando nas dobras dos dois lados; rígido. As duas pontas penduradas são feitas na página.

O script também pinta o tecido (lã gasta com trama, sujeira e desgaste para a barra, remendos e
costuras à mão no capuz e no manto, a borda dobrada e mordida do capuz, a barra em tiras rasgadas,
furos e rasgos pequenos espalhados, tudo no alfa) e grava em cada vértice `_PIN`: o quanto ele volta para a forma vestida a cada passo
(a borda da abertura, o pescoço e o capuz firmes, com um balanço leve, e a túnica quase solta, pendurada).

`npm run build:companion-cloak` roda o Blender e comprime o resultado em
`static/models/companion/cloak.glb` (meshopt, WebP). Com `-- --preview` ele também renderiza o
robô vestido em `tools/blender/out/cloak-preview.png`.

`static/js/companion-cloak.js` transforma cada vértice da túnica e da capinha em partícula e monta
as molas pelos triângulos (arestas, mais uma mola mais mole entre os vértices opostos de dois
triângulos vizinhos, e "zíperes" onde duas bordas se tocam). Cópias de um mesmo vértice (uma
costura, a ponta do capuz) viram uma partícula só e dividem a normal, então a costura não aparece.
Com o manto vestido, cada partícula solta fica presa por uma "amarra" ao ponto firme mais perto
(pescoço, borda do rosto): balança à vontade, mas nunca se afasta dele mais do que no modelo, e a
túnica não estica com o próprio peso. O nó é costurado na gola (anda sobre três partículas dela) e
aparece desde a queda; dele pendem as duas pontas do cordão, cada uma uma corrente de partículas
com gravidade, arrasto, colisão com o corpo e, com o manto vestido, com a frente do manto, e um nó
e uma franja na ponta. O passo da simulação acompanha o quadro (um passo curto por quadro numa tela
de 144 Hz, dois a 30 Hz): com passo fixo de 60 Hz, numa tela de 144 Hz o tecido andava em alguns
quadros e não em outros, enquanto a cabeça andava em todos, e o capuz tremia. Com o manto, os braços
descansam baixos, na frente, saindo debaixo da capinha (`dressForCloak` em `companion-bot.js`),
e o ócio deles fica na frente. Um corpo invisível sob a bola (só colisão, nada desenhado)
segura a túnica; pelos rasgos aparece só o avesso escuro do pano. As partes firmes do tecido (o
capuz) perdem o próprio balanço mais depressa, então acompanham a cabeça sem tremer. O brilho azul dentro do capuz vem dos LEDs (`face.power`), pintado
no shader do tecido, sem luz nova na cena. Quando o robô gira, corre ou pula depressa, o pano vai
junto em boa parte do caminho (`CARRY`, `ALONG`, `LIFT`): a barra ainda esvoaça, mas o manto não abre
deitado nem vira do avesso sobre o capuz. Os dois pés (`companion-feet.js`) também empurram a barra.

## A chegada, cena por cena

`static/js/companion-spawn.js`, chamado por `home-scene.js` a cada quadro (o atributo
`data-arrival` do `#home-scene` diz a cena):

| Cena | Tempo | O que acontece | Som |
|---|---|---|---|
| `sky` | 0–1,5 s | a bola sai da nuvem rodopiando, cada vez maior, e bate no chão; a câmera dá um tranco leve e sobem poeira e folhas | assobio, tum |
| `drop` | 1,5–3 s | os dois braços e os dois pés caem atrás dela, quicam e rolam; a bola para de frente, viseira apagada | assobio, poc, toc |
| `cloak` | 3–4,7 s | o manto cai recolhido em pregas, como um guarda-chuva fechado; o ar o abre e ele flutua para lá e para cá, com a barra ondulando, girando devagar até quase ficar de frente | fwoosh, plop |
| `rise` | 4,7–7,4 s | a bola sobe para dentro do capuz enquanto o manto termina de descer; o pano pousa nela, os braços e os pés entram, e ela ajeita o capuz | farfalhar, zumbido, farfalhar |
| `reveal` | 7,4–9,3 s | pausa com a barra balançando; os olhos acendem de uma vez | ZAP-BEEP, acorde |

O tecido não se atravessa na queda porque nunca se amontoa: o ar o segura, de leve, numa forma que só abre ou fecha
em volta do próprio eixo (`drift` em `companion-cloak.js`), e as molas, o peso e a barra atrasada fazem o resto ([ADR 0050](adr/0050-tela-atras-do-vidro-e-manto-que-flutua.md)).
`tests/companion-cloak.test.mjs` conta os triângulos que se cruzam durante a chegada.

A queda começa quando a página chama `arrive()`, e acontece no lugar e na direção em que o cenário põe o
robô, sobre o chão de verdade dali ([ADR 0048](adr/0048-abertura-na-campina-e-chegada-do-ceu.md)). Quem
prefere menos movimento não vê a queda: o robô já está de pé.

Os sons são sintetizados em `home-audio.js`, como os outros do site. O navegador só deixa tocar
som depois do primeiro toque na página, então quem chega pela primeira vez vê a cena muda.

## No visual de anime retrô

É o único visual do site ([ADR 0047](adr/0047-anime-retro-e-o-unico-visual.md)): `static/js/anime-look.js` troca os materiais do robô e do manto por tons
chapados, desenha o contorno e segura cada desenho por 1/12 s. A simulação do pano não muda: ela segue a cada quadro,
e só o que se mostra é segurado ([ADR 0042](adr/0042-visual-de-anime-retro-por-cima-da-cena.md)).

## Para conferir sem o Flask

`tools/spawn-stage.html` mostra só a chegada, com as luzes e a câmera da home, num servidor
estático na raiz do repositório (ou numa cópia estática da branch). Um botão repete a cena (o
primeiro toque liga o som); o outro faz o robô andar em volta, para ver o tecido em movimento.
