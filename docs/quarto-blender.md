# Modelando o quarto no Blender

O quarto da home (`static/js/home-room.js`) carrega `static/models/room/room.glb` quando ele
existe. Cada objeto de topo do arquivo com o nome de uma parte do quarto substitui o que o código
monta para ela; o resto do quarto continua como está. Dá para trocar um móvel por vez. A decisão
e os limites estão no [ADR 0030](adr/0030-quarto-modelado-no-blender.md).

## Os móveis de hoje: gerados por script

O `room.glb` versionado vem de `tools/blender/build_room_furniture.py`, que modela no Blender,
sem abrir a janela, o quarto inteiro como uma cabana aconchegante, no estilo dos quartos de
jogos de vida no campo: paredes de toras redondas que se cruzam nos cantos, piso de tacos em
espinha de peixe, teto de tábuas com vigas roliças, cama e cadeira de tora com postes de ponta
redonda, roupa de cama xadrez estufada, criado-mudo de toco, tapete creme com flores azul-petróleo,
plantas com folhas de verdade (figueira, jiboia, espada-de-são-jorge) e um pendente geométrico de
madeira. As formas macias vêm de subdivisão, não de bevel fino. Ficam de fora as artes de parede
e o varal de luzes, que o código continua montando. Os móveis são um pouco maiores que o tamanho
real (o robô tem 1,8 m e o quarto 12 m de largura, e no tamanho real ficavam perdidos); as
medidas novas estão em `room_parts.json` e nos obstáculos do robô em `home-room.js`, então quem
mudar o tamanho de um móvel ajusta os dois. A crista das toras fica no plano da parede, por isso
os pôsteres do código continuam pendurados nelas.

Texturas pintadas pelo próprio script (madeira dos móveis, toras, tacos, tecido, xadrez, liso,
folha, anéis de tronco, tapete e um brilho para lâmpada e LED) e oclusão ambiente quente assada nas
cores dos vértices. A cor de cada peça também vai nas cores dos vértices, então são 10 materiais e o
`batchStatic` junta tudo em poucos draws.

Cada textura de madeira e de pano tem também um mapa de normais, tirado do mesmo campo de altura
que pinta a cor, para a luz pegar o relevo: nas toras, veio ondulado, nós, rachaduras de secagem e
as marcas rasas da plaina; nos tacos, veio por tábua, nós, riscos, tábuas levemente abauladas e
frestas fundas; no linho, a trama; no xadrez, a sarja. O tapete tem trama de tricô na cor e um mapa
de pelo em laçadas que se repete a cada 30 cm (no glTF, `KHR_texture_transform` só no mapa de
normais, para o desenho do tapete continuar ocupando a peça toda). Mapas de normais vão como dados
(Non-Color), sem tangentes no arquivo: o three.js calcula pelas derivadas.

## Luz assada: a mesa, o computador e o cafezinho

A mesa, o computador e o cafezinho não usam a oclusão nos vértices: a luz deles é calculada no
Cycles e gravada em textura, por `tools/blender/bake_lighting.py` ([ADR 0031](adr/0031-luz-assada-no-cycles.md)).
O computador é um bege dos anos 90, feito para este quarto: monitor de tubo com a tela num rebaixo
da moldura, o nome SATO-80 no queixo, gabinete deitado com drive de disquete, botão e luzes, e a
caixa dos dois botões grandes na frente. O cafezinho é uma xícara pequena num pires azul-petróleo,
com colher e um torrão de açúcar.

O fluxo, dentro do mesmo script:

1. Cada parte de `BAKED` vira um objeto só e ganha uma segunda UV (`Bake`): Smart UV Project com
   ângulo largo (o bevel fica junto da face que arredonda), ilhas do mesmo tamanho de texel, as
   viradas para baixo e as muito pequenas reduzidas, e a xícara com mais detalhe (`DENSITY`).
2. Dois atlas de 1024 px (`desk` e `computer`, que inclui o café). Cada um é assado duas vezes no
   Cycles (Combined: difusa direta e rebatida, com a cor da peça, mais o que brilha; sem reflexo,
   que só estaria certo de um ponto de vista): de dia e de noite, com o quarto inteiro em volta.
3. As luzes são as do site, nas mesmas unidades (constantes `DAY` e `NIGHT`), mais a janela de dia
   e, de noite, o abajur, a tela do monitor e o varal. Paredes, piso e teto deixam a luz passar,
   como no site; os móveis fazem sombra e rebatem.
4. A textura guarda metade da luz (`BAKE_SCALE`), passa por um alisamento leve que respeita bordas
   e vai em sRGB. O material `baked-<atlas>` leva a de dia como cor base e a de noite como emissiva.

Para conferir sem o Flask, `tools/room-stage.html` mostra só o quarto com as luzes do site, num
servidor estático na raiz do repositório (ou numa cópia estática da branch): um botão troca a
câmera (frente, mesa, cafezinho), outro troca dia e noite, e arrastar gira a vista.

No site, `bakedFinish` desenha essas peças sem iluminação, misturando as duas texturas conforme o
tema. O bake leva uns 20 minutos num processador de 4 núcleos; `BAKE_SAMPLES=16` dá uma prévia em 2 minutos.

Para pôr outra parte no bake, acrescente o nome dela em `BAKED` (com o atlas) e confira o tamanho
dela no atlas. Se o site mudar as luzes do quarto, mude `DAY` e `NIGHT` junto.

Para refazer: `npm run build:room-furniture` (Blender 5; `BLENDER` aponta outro executável;
`-- --preview` grava renders em `tools/blender/out/`). Ele exporta o GLB cru e comprime com
gltf-transform (meshopt, atributos quantizados): cerca de 57 mil triângulos; com os mapas de
normais, as texturas passam de uns 90 KB para uns 870 KB.
`tools/blender/install_mcp_addon.py` instala ou atualiza o addon do MCP do Blender.

Para ajustar um móvel à mão, mude o script (cada parte começa com `part("<nome>")`) ou importe
o GLB no Blender, edite e exporte com o passo a passo abaixo.

## Passo a passo

1. Abra o Blender (4.x) com o repositório na branch do quarto.
2. Na aba Scripting (ou pelo MCP do Blender), rode o gabarito:

   ```python
   ROOM_REPO = r"C:\caminho\para\sato-agents-lab"
   exec(open(ROOM_REPO + "/tools/blender/room_layout.py", encoding="utf-8").read())
   ```

   Ele cria a coleção `referencia-site`, com uma caixa em arame no lugar e no tamanho de cada
   parte de hoje, uma câmera perto da vista de frente do site (`camera-site`), e a coleção
   `quarto`, vazia.
3. Modele dentro de `quarto`. Cada móvel é um objeto de topo com o nome exato da parte (tabela
   abaixo); peças filhas podem ter qualquer nome. Objetos de topo com nomes novos (um gato, um
   chinelo) entram como enfeites.
4. Exporte:

   ```python
   exec(open(ROOM_REPO + "/tools/blender/export_room.py", encoding="utf-8").read())
   ```

   O script grava `static/models/room/room.glb`, lista o que substitui e o que é extra, e avisa
   o que passar do orçamento.
5. Rode `python3 app.py`, abra `http://127.0.0.1:8080`, escolha o Quarto nas configurações e
   confira de dia, de noite e no celular (Ferramentas do desenvolvedor, modo dispositivo, ou o
   próprio celular na mesma rede).

## Coordenadas

Metros. No site, x vai para a direita, y para cima e z para a câmera; o robô fica na origem, em
cima do tapete, e a parede do fundo (com a janela) em z = -3.6. No Blender, z é para cima e o
fundo do quarto fica em y = +3.6; o exportador converte sozinho. O gabarito já está convertido:
modele em cima das caixas.

## O que fica no código

A tela do computador, os dois botões grandes, a cúpula acesa do abajur, o céu da janela, a claridade
do dia perto da janela e as lâmpadas do varal são comandados pelos jogos e pelo dia e a noite. Eles continuam
no código, nos mesmos lugares; o modelo só precisa deixar o espaço:

- tela: centro (3.2, 1.44, -2.716) no site, 0.66 x 0.495 m, virada para a câmera; dentro do
  retângulo da tela nada do modelo pode passar de z -2.72, senão tampa a tela. O monitor de hoje
  tem a frente em z -2.69 e a tela num rebaixo um pouco maior que ela; o halo azul da noite fica
  nessa frente;
- botões: x 3.01 e 3.39, y 1.08, z -2.42, raio 0.12 m;
- cúpula do abajur: (-2.8, 1.18, -3.2);
- janela: vão de x -1.3 a 1.3 e y 1.35 a 3.45 na parede do fundo;
- vapor do café: sai da borda da xícara, em (2.0, 1.035, -2.25) (`COFFEE` em `home-room.js`).

As colisões do robô (`navigation.obstacles` em `home-room.js`) seguem as caixas do gabarito. Se um
móvel mudar de tamanho ou de lugar, ajuste ali também.

## Orçamento para o celular

| | Limite |
|---|---|
| Triângulos (o quarto inteiro) | 60 mil |
| Arquivo | 3 MB |
| Texturas | até 1024 px, de preferência um atlas por grupo de móveis (os atlas assados têm duas, dia e noite) |
| Materiais | até 24 (móveis com o mesmo material viram um só desenho) |

Não há sombras em tempo real no site. A sombra macia embaixo dos móveis e nos cantos vem da
textura: asse a oclusão de ambiente (Cycles, Bake > Ambient Occlusion) e multiplique na cor base.
Isso é o que mais aproxima do clima das referências. Use um só mapa UV (o carregador junta peças do
mesmo material e descarta UVs extras). Sem Draco; meshopt (gltfpack ou gltf-transform) é aceito
se precisar encolher o arquivo.

## Estilo

Das referências (cabana de troncos com luz quente e quarto praiano), sem copiar itens de jogo:

- **Formas**: tudo com quinas arredondadas. Bevel de 1 a 3 cm com 2 ou 3 segmentos, aplicado, e
  Shade Auto Smooth. Troncos e pés roliços, almofadas e colchão fofos.
- **Madeira**: tons de mel e caramelo, veio suave e largo; piso claro em espinha de peixe.
- **Tecidos**: xadrez bege, caramelo e marrom na cama e nas almofadas; linho cru nas cortinas;
  tapete felpudo creme.
- **Cor**: paleta quente e pouco saturada, com verde-sálvia nas plantas e um toque de azul-petróleo.
- **Material**: Principled BSDF, metálico 0, rugosidade 0.6 a 0.9. Nada emissivo além de lâmpadas.

## Partes, por ordem de impacto na vista de frente

| Parte | Hoje | Sugestão |
|---|---|---|
| `bed` | caixa azul | cama de troncos roliços, colchão grosso, edredom e dois travesseiros xadrez |
| `rug` | retângulo vermelho | tapete felpudo creme, cantos arredondados, bem no meio da vista |
| `shell` e `wall-panels` | paredes lisas e ripas | paredes de troncos horizontais ou lambri arredondado, piso em espinha de peixe |
| `window` e `curtains` | moldura fina, faixas laranja | moldura grossa de madeira, cortina de linho com dobras |
| `desk`, `computer`, `chair` | caixas | mesa maciça arredondada, computador bege de cantos suaves, cadeira de madeira com almofada |
| `nightstand` | caixa | toco de árvore como criado-mudo, abajur de base de cerâmica |
| `beanbag` | duas esferas | almofadão xadrez fofo |
| `pendant` | cone verde | luminária de madeira ou vime, geométrica |
| `chest`, `wardrobe`, `shelf-left`, `shelf-right` | caixas | madeira clara com puxadores redondos, livros com lombadas arredondadas |
| `plant-*` | esferas | vasos de cerâmica com folhas modeladas |
| demais | | `clock`, `door`, `wall-art`, `desk-items`, `chest-items`, `floor-books`, `desk-lamp`, `bin`, `string-lights` |

A lista completa, com o centro e o tamanho de cada parte, está em `tools/blender/room_parts.json`.
