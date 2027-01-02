# Architecture Decision Records

Cada ADR registra uma decisão de arquitetura: contexto, decisão, consequências e
quando revisitar. ADRs não são editados depois de aceitos; para mudar uma decisão,
crie um ADR novo com `Substitui: NNNN` e marque o antigo como `Substituído por NNNN`.

| # | Decisão | Status |
|---|---------|--------|
| [0001](0001-monolito-modular.md) | Monólito modular em Flask | Aceito |
| [0002](0002-sse-em-vez-de-websocket.md) | SSE em vez de WebSocket | Aceito |
| [0003](0003-chat-sem-tools-e-contexto-no-servidor.md) | Chat público sem tools e contexto montado no servidor | Aceito |
| [0004](0004-fila-duravel-em-sqlite.md) | Fila durável do chat em SQLite | Aceito |
| [0005](0005-cache-de-fontes.md) | Cache de fontes com invalidação explícita | Aceito |
| [0006](0006-front-vendorizado-sem-framework.md) | Front vendorizado, sem framework e sem CDN | Aceito |
| [0007](0007-deploy-por-pull-com-rollback.md) | Deploy por pull fast-forward com rollback | Aceito |
| [0011](0011-icones-svg-sem-emoji.md) | Ícones SVG do sprite Lucide, nunca emoji; botões com uma palavra | Aceito |
| [0012](0012-texto-rico-markdown-padrao.md) | Texto gerado é Markdown e aparece estilizado em todo o site | Aceito |
| [0016](0016-chat-da-home-aberto-a-visitantes.md) | Chat da home aberto a visitantes, sem senha, com limite por IP | Aceito |
| [0017](0017-base-de-conhecimento-escrita-pelo-leo.md) | Base de conhecimento escrita pelo Léo, com fonte, autoria e diff aprovado | Aceito |
| [0024](0024-rankings-dos-minigames-publicos.md) | Rankings dos minigames da home, públicos e sem conta | Aceito |
| [0028](0028-perfil-publico-para-buscadores-e-agentes.md) | Perfil público (/sobre, llms.txt, JSON-LD, sitemap) para buscadores e agentes de IA | Aceito |
| [0029](0029-entregas-e-experimentos-curados.md) | Entregas e experimentos curados pelo Léo no chat e no perfil público | Aceito |
| [0030](0030-quarto-modelado-no-blender.md) | Móveis do quarto modelados no Blender e carregados em glTF | Substituído por 0037 |
| [0031](0031-luz-assada-no-cycles.md) | Luz da mesa assada no Cycles, em texturas de dia e de noite | Substituído por 0037 |
| [0032](0032-manto-do-robo-simulado-no-navegador.md) | Manto do robô simulado como tecido no navegador | Aceito; queda do manto mudada pelo 0050 |
| [0033](0033-floresta-de-um-mapa-so.md) | Floresta gerada de um mapa só, com modelos do Blender e luz do dossel assada | Aceito |
| [0034](0034-grama-na-gpu-e-troca-gradual.md) | Grama gerada na placa de vídeo e troca gradual de detalhe na floresta | Aceito; troca de detalhe substituída por 0054 |
| [0035](0035-som-da-floresta-por-lugar.md) | Som da floresta mixado no navegador, cada fonte no seu lugar | Aceito |
| [0036](0036-robo-menor-cenarios-em-dobro.md) | O robô com metade do tamanho: os cenários dobram em volta dele | Aceito |
| [0037](0037-casa-a-beira-mar.md) | Uma casa à beira-mar no lugar do quarto, pintada e com a luz assada, no mundo da floresta | Aceito |
| [0038](0038-robo-com-pes-e-motor-de-movimento.md) | O robô anda com pés próprios, movido por um motor de aventura 3D | Aceito |
| [0039](0039-obstaculos-por-altura-e-costa-aberta.md) | O que barra o robô é a altura das coisas, e a costa segue até o horizonte | Aceito |
| [0040](0040-nada-aos-pedacos-e-um-so-ar.md) | Tronco e pedra não somem aos pedaços, planta só nasce onde vive, e o longe tem um ar só | Aceito |
| [0041](0041-site-publico-so-com-home-e-chat.md) | O site público tem só a home e o chat | Aceito |
| [0042](0042-visual-de-anime-retro-por-cima-da-cena.md) | O visual de anime retrô é uma camada por cima da cena, e uma escolha | Aceito; escolha substituída pelo 0047; exceção da tela do computador no 0050 |
| [0043](0043-testes-de-cena-essenciais-no-pr.md) | No PR rodam os testes essenciais da cena; na `main`, todos | Aceito |
| [0044](0044-folha-toma-a-forma-do-gemeo.md) | Folha toma a forma da versão leve, e luz não mexe no recorte do robô | Aceito; troca de detalhe substituída por 0054 |
| [0045](0045-janela-so-para-quem-tapa-o-robo-todo.md) | A janela de ver através só abre quando o robô está quase todo tapado | Aceito |
| [0046](0046-nuvem-pintada-com-relevo.md) | A pintura é um lugar do cenário: nuvem com relevo e um ponto de vista | Aceito |
| [0047](0047-anime-retro-e-o-unico-visual.md) | O anime retrô é o único visual da cena | Aceito |
| [0048](0048-abertura-na-campina-e-chegada-do-ceu.md) | A home abre na campina, e o robô cai do céu | Aceito |
| [0049](0049-home-escrita-no-ceu.md) | A home é escrita no céu, com abertura em traço | Aceito |
| [0050](0050-tela-atras-do-vidro-e-manto-que-flutua.md) | A tela do computador é impressa por cima do filtro, atrás de um vidro, e o manto cai aberto | Aceito |
| [0051](0051-interface-em-papel-giz-e-primeiro-oi.md) | Interface de papel, abertura em giz e conversa que começa com um "oi" | Aceito; entrada direta de quem já tem conversa substituída pelo 0052 |
| [0052](0052-toda-visita-comeca-com-oi-e-icone-a-giz.md) | Toda visita começa só com o "oi", o site se chama Sato Agents e o robô a giz é o ícone | Aceito |
| [0053](0053-balao-de-contorno-unico-com-motion.md) | O balão de fala é um contorno só, com a perninha, animado com Motion | Aceito |
| [0054](0054-coisas-que-se-mexem-e-planta-igual-de-longe.md) | Coisas que se mexem na casa, planta igual de longe e câmera que não entra em nada | Aceito |
| [0055](0055-cada-fala-sai-de-quem-fala.md) | Cada fala sai de quem fala: o visitante por baixo, o robô num balão escuro | Aceito |
| [0056](0056-so-a-casa-e-um-mar-vivo.md) | Só a casa à beira-mar na home, com um mar em que se boia e mergulha, e plantas mais simples | Aceito |
| [0057](0057-moita-inteira-e-mar-num-desenho-so.md) | A moita afina inteira, sem corte, e as ondas do robô cabem num desenho só | Aceito |
| [0058](0058-camera-de-distancia-fixa-que-abre-a-casa.md) | A câmera mantém a distância e a casa se abre para ela | Aceito |
| [0059](0059-fisica-propria-para-coisas-soltas-e-volei.md) | Coisas soltas e vôlei com física própria, sem motor de física | Aceito |
| [0060](0060-pecas-soltas-o-menino-e-o-outro-lado.md) | Peças soltas, o menino da praia e o outro lado do túnel vêm em módulos que só sabem se desenhar | Aceito |
| [0061](0061-conversa-e-escolha-dentro-da-cena.md) | Conversa e escolha acontecem dentro da cena, no balão de quem fala | Aceito |
| [0062](0062-travessia-no-escuro-entre-dois-cenarios.md) | A travessia do túnel troca de cenário no escuro, e ninguém fica preso | Aceito |

## Modelo

```markdown
# NNNN. Título no imperativo

- Status: Proposto | Aceito | Substituído por NNNN
- Data: AAAA-MM-DD

## Contexto
Problema, forças e restrições.

## Decisão
O que foi decidido, em uma ou duas frases diretas.

## Consequências
O que fica mais fácil, o que fica mais difícil, riscos aceitos.

## Alternativas consideradas
Opção — por que não.

## Revisitar quando
Sinal concreto que reabre a decisão.
```
