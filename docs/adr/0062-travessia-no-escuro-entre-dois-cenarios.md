# 0062. A travessia do túnel troca de cenário no escuro, e ninguém fica preso

- Status: Aceito
- Data: 2027-01-02
- Completa a [0060](0060-pecas-soltas-o-menino-e-o-outro-lado.md) e a [0061](0061-conversa-e-escolha-dentro-da-cena.md)

## Contexto

O santuário é parte da casa; o mirante é outro cenário. Quem atravessa deve sentir um caminho só: entrar no escuro, tudo
apagar e, quando a câmera se afasta, já estar do outro lado. O mirante leva segundos para ficar pronto num iPhone.

## Decisão

- **A pergunta vem antes do passo.** A entrada da passagem é uma barreira até alguém dizer "Sim" (`home-passage.js`). Ela
  pergunta uma vez a cada aproximação; depois do "Não", só pelo botão ou voltando de longe.
- **A troca acontece com a tela toda preta** (`home-crossing.js`). Do outro lado, a câmera começa tão perto que só o preto
  da passagem cabe na imagem: tirar a camada escura não mostra diferença, e o afastamento revela o muro.
- **O mirante começa a carregar quando a porta do túnel se abre**, não com a casa.
- **Vale nos dois sentidos.** A mesma passagem, no muro vermelho, traz de volta ao santuário com a porta aberta.
- **Ninguém fica preso.** A porta não se fecha com alguém dentro. Se o outro lado não carregar, o robô sai por onde entrou.
  Qualquer erro devolve a câmera e os comandos.
- **Com movimento reduzido** não há apagar gradual nem afastamento: a tela fica preta e volta do outro lado.
- **Dentro do santuário a câmera mede as paredes de verdade** (`block`, em `home-tunnel.js`), e as luzes do dia se apagam
  conforme se entra (`gloom`).

## Consequências

Os dois cenários ficam na memória depois da primeira ida. Os comandos de andar somem durante a travessia, que leva uns sete
segundos quando o mirante já está pronto.

## Alternativas consideradas

- Usar o portal que troca os outros cenários: desenha os dois ao mesmo tempo, mais pesado, e não é um caminho a pé.
- Carregar o mirante junto com a casa: pesaria para quem nunca chega ao túnel.

## Revisitar quando

A memória de um iPhone real não aguentar os dois cenários, ou surgir um terceiro lugar ligado pela passagem.
