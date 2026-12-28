# 0048. A home abre na campina, e o robô cai do céu

- Status: Aceito
- Data: 2026-12-27
- Substitui: a chegada pelo tubo do [ADR 0032](0032-manto-do-robo-simulado-no-navegador.md) (o manto simulado continua)

## Contexto

A home abria num papel de parede desenhado, com o robô no meio da tela e a conversa em caixas em
volta dele. A campina pintada ([ADR 0046](0046-nuvem-pintada-com-relevo.md)) era um canto da casa à
beira-mar que só se achava andando. O Léo aprovou um conceito em que ela é a primeira coisa que se
vê: quase só céu, o robô pequeno embaixo e a conversa escrita direto no céu. Num campo aberto, um
tubo de vidro descendo do nada não faz sentido, e ele pediu que as peças caíssem do próprio céu.

## Decisão

- A cena abre no cenário `room`, na campina. Se ele falha ou passa de 30 s carregando, ela abre em
  `black`, o papel de parede, que não depende de download grande.
- Um cenário pode dizer onde o robô fica fora da exploração e como a câmera o enquadra (`front`).
  Na campina é `FRONT`, em `seaside-layout.js`: horizonte a 64% da altura da tela, pés a 83%, capuz
  por volta de 56%, no celular e no desktop. Sem `front`, vale o enquadramento de antes.
- As peças vêm do céu: a bola, os braços, os pés e por fim o manto, que o ar abre. O chão reage
  (poeira, folhas, um tranco leve da câmera). O tubo sai do site, com o modelo e os sons dele.
- A queda só começa quando a página chama `arrive()`. Quem prefere menos movimento vê o robô pronto.
- Os testes de navegador abrem em `black`, que é leve; `home-opening.spec.cjs` abre de verdade na
  campina e confere o enquadramento e a volta para `black`.

## Alternativas consideradas

- Só a pintura como imagem de fundo na abertura, e a cena depois: mais leve, mas a troca aparece, e
  o robô não pisa, não faz sombra nem amassa a grama.
- Abrir em `black` e atravessar um portal para a campina: a primeira vista não seria a do conceito.
- Mudar o enquadramento em todos os cenários: dentro do quarto e do laboratório o robô pequeno e
  embaixo deixa o teto no lugar do céu.

## Consequências

- A abertura baixa uns 11,8 MB, contra 3,2 MB. Num desktop, até a queda começar, passou de 5 s para
  11 s a 20 Mbps, e de 4,6 s para 8 s sem limite de rede. Em celular real ainda não foi medido.
- A chegada passa de 9,9 s para 9,3 s, e a primeira cena se chama `sky`, não mais `tube`.
- Mudar o relevo ou as nuvens perto do ponto de abertura muda a primeira vista do site.

## Revisitar quando

A espera na abertura incomodar em celular ou rede lenta. O primeiro corte é baixar só a luz do dia
ou a da noite (cerca de 0,9 MB); depois, adiar o que a campina não mostra, como o interior da casa.
