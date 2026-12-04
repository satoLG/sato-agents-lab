# 0019. Ideias nascem no chat com o Mapeador; quadro por projeto

- Status: Aceito
- Data: 2026-12-04
- Complementa: [0009](0009-kanbagent-pagina-com-escrita-protegida.md) (o card continua nascendo em `ideia` com a ideia original
  intacta) e [0014](0014-time-de-agentes-com-papeis.md) (o Mapeador ganha uma ação no chat)

## Contexto
Com o kanbagent virando um app de chat, anotar ideia num formulário do quadro ficou fora do lugar: o
Sato já conversa com o Mapeador para amadurecer a ideia e depois copiava o resultado para o quadro. O
quadro único também misturava cards de repositórios sem relação; projeto existia, mas era cadastrado à
mão e o quadro só tinha um filtro.

## Decisão
- O quadro não cria cards. A coluna Ideia leva para a DM do Mapeador.
- O Mapeador cria o card emitindo um bloco `<novo_card>{json}</novo_card>` no fim da resposta, com
  título, projeto (slug), `repo` ou `novo_repo`. O worker do chat valida, cria e troca o bloco pelo link.
  Ele não ganha ferramenta nova nem acesso à API: o servidor é quem grava.
- A ideia original do card são as mensagens do Sato na conversa desde o último card criado nela, não o
  resumo do modelo (que só serve se não houver mensagem).
- Só a DM do Mapeador processa o bloco; nos outros agentes e nos grupos ele é texto comum.
- Escolher um repositório num card sem projeto liga o card ao projeto que já tem o repo ou cria um
  projeto com o nome do repo (slug único). Cada projeto tem quadro próprio em `/kanbagent/projetos/<slug>`.

## Consequências
- Ideia e card ficam no mesmo lugar; o Sato não reescreve nada.
- Projetos aparecem sozinhos, um por repositório; juntar repos num projeto ainda é na página Projetos.
- O card pode nascer de um texto que o modelo gerou com dado errado (projeto ou repo). Risco aceito: o
  card fica em `ideia`, visível na conversa, e nada executa sem a aprovação do Sato.
- O formulário `POST /kanbagent/cards` e a API seguem para o Hermes e para testes.

## Alternativas consideradas
- Dar ao Mapeador uma ferramenta (`kanbagent.sh criar`): exigiria mexer no perfil do Hermes e deixaria o
  modelo escrever direto na API; o bloco mantém a escrita no servidor, testável sem modelo.
- Quadro por projeto obrigatório (sem "Todos"): esconderia cards sem repo nem projeto.

## Revisitar quando
O Mapeador criar card sem o Sato pedir, ou projetos automáticos virarem ruído (muitos repos com um card só).
