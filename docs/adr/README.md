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
| [0008](0008-dashboard-read-only-tolerante.md) | Dashboard read-only e tolerante a fontes ausentes | Aceito |
| [0009](0009-kanbagent-pagina-com-escrita-protegida.md) | kanbagent no site, com banco próprio e escrita protegida | Aceito (acesso substituído por 0010) |
| [0010](0010-login-do-site-protege-dashboard-e-kanbagent.md) | Login do site protege dashboard e kanbagent; só a home é pública | Aceito |
| [0011](0011-icones-svg-sem-emoji.md) | Ícones SVG do sprite Lucide, nunca emoji; botões com uma palavra | Aceito |
| [0012](0012-texto-rico-markdown-padrao.md) | Texto gerado é Markdown e aparece estilizado em todo o site | Aceito |
| [0013](0013-proposta-aprovada-e-a-spec.md) | A proposta aprovada é a spec: critérios de aceite, spec no PR, constituição do repo | Aceito |
| [0014](0014-time-de-agentes-com-papeis.md) | Time de agentes com papéis: Mapeador, Planejador, Programador e Revisor | Aceito |
| [0015](0015-evals-do-kanbagent.md) | Evals do kanbagent: tarefas de PRs antigos, testes escondidos e banco separado | Aceito |
| [0016](0016-chat-da-home-aberto-a-visitantes.md) | Chat da home aberto a visitantes, sem senha, com limite por IP | Aceito |
| [0017](0017-base-de-conhecimento-escrita-pelo-leo.md) | Base de conhecimento escrita pelo Léo, com fonte, autoria e diff aprovado | Aceito |
| [0018](0018-mapa-vivo-dos-fluxos-publico.md) | Mapa vivo dos fluxos, público e gerado do código | Aceito |
| [0019](0019-ideias-nascem-no-chat-e-quadro-por-projeto.md) | Ideias nascem no chat com o Mapeador; quadro por projeto | Aceito |
| [0020](0020-lider-delega-ao-time-com-limites.md) | O Líder delega ao time no chat, com limites | Aceito |
| [0021](0021-fluxo-configuravel-por-projeto.md) | Fluxo configurável por projeto: gatilho → agentes → aprovação | Aceito |
| [0022](0022-agentes-ajustaveis-sem-codigo.md) | Agentes ajustáveis sem código, dentro do papel | Aceito |
| [0023](0023-motor-e-reserva-por-agente.md) | Motor e reserva configuráveis por agente | Aceito |
| [0024](0024-rankings-dos-minigames-publicos.md) | Rankings dos minigames da home, públicos e sem conta | Aceito |
| [0025](0025-agentes-enxergam-o-quadro-no-chat.md) | Os agentes enxergam o quadro no chat, cada um pelo seu papel | Aceito |
| [0026](0026-revisor-reve-o-veredito-no-chat.md) | O Revisor revê o veredito do card na conversa | Aceito |
| [0027](0027-mapeador-e-planejador-agem-no-chat.md) | O Mapeador reescreve a proposta e o Planejador combina o plano pelo chat | Aceito |
| [0028](0028-perfil-publico-para-buscadores-e-agentes.md) | Perfil público (/sobre, llms.txt, JSON-LD, sitemap) para buscadores e agentes de IA | Aceito |
| [0029](0029-entregas-e-experimentos-curados.md) | Entregas e experimentos curados pelo Léo no chat e no perfil público | Aceito |
| [0030](0030-quarto-modelado-no-blender.md) | Móveis do quarto modelados no Blender e carregados em glTF | Substituído por 0037 |
| [0031](0031-luz-assada-no-cycles.md) | Luz da mesa assada no Cycles, em texturas de dia e de noite | Substituído por 0037 |
| [0032](0032-manto-do-robo-simulado-no-navegador.md) | Manto do robô simulado como tecido no navegador | Aceito |
| [0033](0033-floresta-de-um-mapa-so.md) | Floresta gerada de um mapa só, com modelos do Blender e luz do dossel assada | Aceito |
| [0034](0034-grama-na-gpu-e-troca-gradual.md) | Grama gerada na placa de vídeo e troca gradual de detalhe na floresta | Aceito |
| [0035](0035-som-da-floresta-por-lugar.md) | Som da floresta mixado no navegador, cada fonte no seu lugar | Aceito |
| [0036](0036-robo-menor-cenarios-em-dobro.md) | O robô com metade do tamanho: os cenários dobram em volta dele | Aceito |
| [0037](0037-casa-a-beira-mar.md) | Uma casa à beira-mar no lugar do quarto, pintada e com a luz assada, no mundo da floresta | Aceito |
| [0038](0038-robo-com-pes-e-motor-de-movimento.md) | O robô anda com pés próprios, movido por um motor de aventura 3D | Aceito |
| [0039](0039-obstaculos-por-altura-e-costa-aberta.md) | O que barra o robô é a altura das coisas, e a costa segue até o horizonte | Aceito |
| [0040](0040-nada-aos-pedacos-e-um-so-ar.md) | Tronco e pedra não somem aos pedaços, planta só nasce onde vive, e o longe tem um ar só | Aceito |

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
