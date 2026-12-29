# 0032. Manto do robô simulado como tecido no navegador

- Status: Aceito; chegada pelo tubo substituída pelo [0048](0048-abertura-na-campina-e-chegada-do-ceu.md), queda do manto pelo [0050](0050-tela-atras-do-vidro-e-manto-que-flutua.md)
- Data: 2026-12-23

## Contexto

O Léo quis um robô principal novo: a mesma bola branca de viseira com LEDs, agora com um manto
marrom rasgado de RPG, e uma chegada nova em cinco cenas (tubo, peças soltas, manto caindo por
cima, robô se erguendo por baixo do pano, olhos acendendo). O manto precisa de simulação de
tecido. Depois da chegada o robô continua vivo: flutua, anda no modo explorar, atravessa portais,
imita gestos e joga, e o manto tem de acompanhar tudo isso.

## Decisão

- A forma do manto vestido, o tecido (cor com recortes em alfa para a barra rasgada e os rasgos,
  mapa de normais) e o quanto cada vértice segura essa forma (`_PIN`) vêm do Blender, por script:
  `tools/blender/build_companion_cloak.py` gera `static/models/companion/cloak.glb`.
- A física roda no navegador (`static/js/companion-cloak.js`): Verlet nos vértices, molas nas
  arestas e entre triângulos vizinhos, gravidade, arrasto do ar, um vento leve e colisão com a
  bola, os braços, o chão, um corpo invisível sob a bola e, na queda, o tubo. Cada partícula é puxada
  para o seu lugar no manto vestido, levado pela cabeça, com força `_PIN` × `attach`.
- A chegada (`static/js/companion-spawn.js`) é roteirizada, menos o tecido: tubo, bola e braços
  seguem curvas fixas e terminam sempre iguais; o manto cai solto (`attach` 0) e é vestido aos
  poucos enquanto a bola sobe (`attach` até 1).
- Por dentro o manto é escuro: pelos rasgos e por baixo da barra aparece o avesso do pano. Um
  miolo preto desenhado sob a bola chegou a existir, mas aparecia como um cilindro quando o manto
  balançava, e saiu; ficou só a colisão.
- Quem prefere menos movimento vê o robô já de manto, preso rígido à cabeça, sem simulação.

## Consequências

- A chegada passa de 4,6 s para 9,9 s, e o cumprimento do robô vem depois dela.
- O site baixa uns 170 KB a mais (o `cloak.glb`, com a textura de 1024 px) e gasta cerca de
  1,2 ms por quadro de CPU na física (1,3 mil partículas, 7,6 mil molas, 4 iterações a 60 Hz,
  medido no Node num desktop). No celular deve ficar abaixo de 5 ms.
- O tecido não colide consigo mesmo; o manto e a capinha podem se atravessar em movimentos bruscos.
- Os robôs do Time (kanbagent) e os inimigos do teste de combate continuam sem manto.

## Alternativas consideradas

- Simular no Blender e exportar a animação (morph targets ou ossos): fica fiel à cena, mas só
  cobre os 10 segundos da chegada; o manto parado no resto do tempo pareceria de plástico, e o
  arquivo cresceria com cada quadro.
- Física num motor pronto (Ammo, Rapier, Cannon): wasm e dezenas de KB a mais para um pano só,
  contra o ADR 0006.

## Revisitar quando

A física pesar no celular (quadros acima de 33 ms com o robô parado) ou o Léo pedir mais peças de
pano; aí vale reduzir a malha no script ou passar a simulação para um shader.
