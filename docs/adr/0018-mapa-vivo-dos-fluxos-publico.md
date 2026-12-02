# 0018. Mapa vivo dos fluxos, público e gerado do código

- Status: Aceito
- Data: 2026-12-01
- Complementa: [0010](0010-login-do-site-protege-dashboard-e-kanbagent.md) (mais uma página pública,
  sem dar acesso ao dashboard nem ao kanbagent) e [0002](0002-sse-em-vez-de-websocket.md)

## Contexto
O Sato quer uma documentação educativa do sistema que mostre os processos acontecendo: o chat do
site, mensagens do Telegram chegando ao Hermes, a sincronização do RAG com o GitHub, o caminho de uma
ideia até a entrega no kanbagent, deploys e mudanças no próprio Hermes. Documentação em Markdown
envelhece em silêncio; um diagrama estático não mostra nada acontecendo.

## Decisão
- `/fluxos` é pública. O conteúdo vem de `hermes_dashboard/flow_map.py`: cada fluxo tem passos com
  explicação, tecnologias e referências a arquivos/símbolos do repositório. `tests/test_flow_map.py`
  falha se uma referência sumir, então mudar um mecanismo obriga a atualizar o mapa no mesmo PR.
- Números do mecanismo (cadeia de modelos, timeout, agenda do RAG, etapas e agentes do kanbagent) são
  lidos do código e da configuração em tempo de execução, não escritos no texto.
- Cada fluxo mostra o último commit que mexeu nos seus arquivos (o repositório é público).
- Eventos ao vivo chegam por um único SSE (`/api/fluxos/stream`, `streaming.Feed`, coleta a cada 3 s
  só enquanto alguém olha). As fontes são lidas só para leitura: fila do chat, `state.db` do Hermes,
  kanbagent, execuções do cron, checkpoint do RAG, evals e o reflog do git.
- Cada evento leva só fluxo, passo, horário e um rótulo curto (canal, número do card, nome da
  ferramenta, commit). Nunca texto de pergunta ou resposta, título de card, IP, máquina, caminho ou
  e-mail; a linha do reflog é reduzida a horário e commit.

## Consequências
- O mapa fica certo por construção nas partes que o teste cobre (arquivos e símbolos). O texto
  explicativo ainda depende de quem muda o mecanismo, mas o teste aponta onde olhar.
- Visitantes veem o ritmo de uso (quando chegam mensagens, quando há deploy), não o conteúdo.
- Uma fonte quebrada só some do feed (`fontes_com_erro`), não derruba a página.

## Alternativas consideradas
- Página atrás do login — perde o propósito de vitrine técnica do portfólio.
- Diagrama em Mermaid/Markdown no repositório — não mostra eventos e envelhece sem aviso.
- WebSocket ou um stream por fonte — contra o ADR 0002; um Feed compartilhado basta.

## Revisitar quando
O ritmo de eventos revelar algo que não deveria ser público, ou o custo da coleta aparecer no
consumo de CPU do serviço.
