# 0041. O site público tem só a home e o chat

- Status: Aceito
- Data: 2026-12-26
- Substitui: 0008, 0009, 0010, 0013, 0014, 0015, 0018, 0019, 0020, 0021, 0022, 0023, 0025, 0026, 0027

## Contexto
O site vai rodar numa VM na nuvem, feita para mostrar coisas públicas a visitantes e recrutadores.
O dashboard e o kanbagent mostravam e alteravam dados privados da máquina onde o Hermes roda.

## Decisão
Remover dashboard, kanbagent, `/fluxos` e a página de login. Ficam a home, o chat, os minigames
e o perfil para buscadores e agentes. O chat só recebe documentos de repositórios públicos
(`rag_commit_state/public_repos.json`); sem essa lista, nenhum documento de repositório entra.

## Consequências
Menos código e menos superfície exposta. Não há mais painel de observabilidade nem quadro no site.
Os bancos antigos não são apagados pelo código.

## Alternativas consideradas
Manter atrás do login: o código e o acesso aos dados privados continuariam na VM pública.

## Revisitar quando
Houver necessidade de um painel privado, em outro serviço e fora da máquina pública.
