# 0033. Floresta gerada de um mapa só, com modelos do Blender e luz do dossel assada

- Status: Aceito
- Data: 2026-12-24

## Contexto

A floresta da home era um gramado com um riacho opaco e árvores de copa redonda. O Léo pediu
uma mata atlântica fechada, um córrego transparente que se acompanha por uma trilha até uma
cachoeira, cabana, fogueira e texturas mais reais, sem perder o traço de desenho. O mapa fica
bem maior e com milhares de plantas, e a cena não pode engasgar no notebook nem no celular.

## Decisão

- O mapa inteiro são funções puras em `static/js/forest-layout.js`: onde passa a água, a trilha,
  o relevo, o que se pode pisar e onde nasce cada planta. O navegador, o Blender (que assa a
  luz) e os testes leem o mesmo arquivo.
- Os modelos são nossos, gerados por scripts em `tools/blender/`, e chegam num único
  `static/models/forest/forest.glb`, cada planta com uma versão leve para longe.
- As plantas são instanciadas: a cada quadro só as que aparecem na câmera são desenhadas, as
  distantes com a versão leve.
- A sombra da mata no chão é assada no Cycles numa imagem só, vista de cima
  (`static/textures/forest/light.webp`). Não há sombra em tempo real.
- Água, cachoeira e fogo são shaders próprios, sem reflexo nem passada extra.

## Consequências

- Mudar o lugar de plantas ou o relevo pede assar a luz de novo (`npm run build:forest -- --only=light`,
  uns quatro minutos), senão as sombras ficam onde estavam.
- O download da floresta passa a cerca de 2,7 MB, só quando ela é escolhida.
- Os testes provam no próprio mapa que a trilha está livre, que ninguém pisa na água fora das
  pedras e que a clareira do tiro ao alvo segue aberta.
- Saem do repositório as copas e a grama adaptadas do folio-2025, que só a floresta usava.

## Alternativas consideradas

- Baixar modelos prontos: o ambiente em que a cena foi feita não alcançava os acervos de licença
  livre (Poly Haven, ambientCG, Quaternius), e juntar autores diferentes deixa o conjunto desigual.
  Continua possível trocar uma planta por vez no `forest.glb`.
- Modelar a floresta inteira como uma malha só no Blender: mais simples de carregar, mas grande
  demais para baixar e sem descartar o que está fora da câmera.
- Sombra em tempo real: pesa em todo quadro para uma mata que não muda.

## Revisitar quando

O celular não segurar 30 quadros por segundo na floresta, ou outro cenário também precisar de
vegetação.
