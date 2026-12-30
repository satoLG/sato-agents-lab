# 0055. Cada fala sai de quem fala: o visitante por baixo, o robô num balão escuro

- Status: Aceito
- Data: 2026-12-30

## Contexto

O balão do "oi" apontava para o robô, mas quem diz "oi" é o visitante. As respostas do robô eram escritas direto sobre
a cena (ADR 0049) e, conforme o que passava atrás, o texto branco ficava difícil de ler. O Léo pediu que as três falas
da home (o "oi", a sugestão e a resposta) usassem o balão do ADR 0053, cada uma saindo do seu dono.

## Decisão

- **O "oi" é do visitante:** a perninha entra por baixo da tela. Na tela baixa ele fica ao lado do robô, não em cima.
- **A sugestão sai do campo de texto**, para cima, e volta para ele. Continua aparecendo só com os balões recolhidos.
- **A resposta do robô, na visão das últimas falas, é um balão escuro e translúcido** que sai da cabeça dele e volta
  para ela ao recolher. A cor é a do fundo da conversa aberta (`--sky-shade`), mais densa de dia (`--speech-shade`,
  68% em vez de 55%), para o texto branco ter contraste de 4,5:1 até sobre uma nuvem branca.
- **Esse balão fica logo acima do capuz, com a perninha encostando nele**, onde quer que o robô esteja na tela, e cresce
  para cima. Ele ignora o balanço da respiração, para o texto ficar parado, e só desliza quando o robô muda de lugar.
  A última pergunta segue no alto, e o balão nunca a cobre.
- **A resposta mostra só as linhas que cabem entre a pergunta e o capuz**, no máximo cinco; o resto abre em "Ver mais".
  Em telas baixas (até 680 px), a pergunta ocupa uma faixa só, com o horário ao lado.
- **O contorno é desenhado em volta do texto** (`seated`). O balão já nasce do tamanho da resposta, para as letras não
  passarem da borda nem empurrarem as linhas enquanto são escritas.

Isto substitui, do ADR 0049, "só a pergunta fica num balão" e, do 0053, "as respostas do robô seguem sem balão". A
conversa inteira continua como estava, e a última pergunta segue num papel sem perninha.

## Consequências

A cena fica um pouco mais coberta quando a resposta é longa. Com o celular deitado, a coluna das falas sobe para o
espaço entre o nome do site e o botão de tema, para o balão caber acima do robô.

## Alternativas consideradas

- A resposta no alto da tela, com uma perninha curta só apontando para o robô: foi a primeira prévia, e o balão não
  parecia sair dele.
- A mesma opacidade da conversa aberta (55%): sobre uma nuvem branca, o contraste ficava abaixo de 4,5:1.
- Desfocar a cena atrás do balão: precisa de um recorte à parte, que não acompanha bem o contorno em movimento.

## Revisitar quando

Houver mais de uma sugestão ao mesmo tempo, ou a pergunta também precisar de perninha.
