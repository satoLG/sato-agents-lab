# 0047. O anime retrô é o único visual da cena

- Status: Aceito
- Data: 2026-12-27
- Substitui: a parte "é uma escolha, e o padrão não muda" do [ADR 0042](0042-visual-de-anime-retro-por-cima-da-cena.md)

## Contexto

O anime retrô entrou como opção nas configurações, desligado de início. O Léo testou, gostou e decidiu que ele é a cara
do site. Com duas aparências, quem chega pela primeira vez via a que não é a do site, e cada mudança de cenário tinha
de ser conferida nas duas.

## Decisão

- **Sem escolha.** A opção "Visual" sai das configurações, e a preferência guardada no aparelho é apagada.
- **Ligado antes de aparecer.** `anime-look.js` é baixado enquanto o robô é montado, e os materiais dele são trocados
  antes de compilar os primeiros shaders, atrás da tela de carregamento. Ninguém vê a troca.
- **Se não der, a cena aparece como é.** Módulo que não carrega ou shader recusado pela placa deixa a cena sem a camada,
  sem aviso na tela: não há mais nada que a pessoa possa escolher. O motivo vai para o console.
- O resto do ADR 0042 continua valendo: a camada, os tons do robô, os 12 desenhos por segundo e a versão leve do celular.

## Alternativas consideradas

- Anime como padrão, com a opção de voltar: mantém as duas aparências para conferir a cada mudança.
- Desligar sozinho em aparelho lento: a cena já reduz a resolução quando os quadros atrasam, e isso vale com a camada.

## Consequências

Todo mundo baixa o módulo e paga as passadas de tela. Prévias e testes de cena passam a ser sempre com ele.

## Revisitar quando

Um celular comum não segurar 30 quadros por segundo.
