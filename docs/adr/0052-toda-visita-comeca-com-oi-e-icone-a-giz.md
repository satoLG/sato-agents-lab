# 0052. Toda visita começa só com o "oi", e o robô a giz é o ícone do site

- Status: Aceito
- Data: 2026-12-30

## Contexto

O ADR 0051 deixava o começo limpo só na primeira visita: quem já tinha conversa salva recebia a interface inteira de
uma vez. Na prática o Léo, que sempre tem conversa, nunca via o "oi". O site também ainda se chamava "Sato Agents Lab",
diferente do endereço, e usava uma foto como ícone.

## Decisão

- **O "oi" abre toda visita e toda recarga**, com ou sem conversa salva. O balão fica sobre a cabeça do robô. O CSS
  lista o que pode aparecer antes da resposta; um controle novo fica escondido sem precisar entrar numa lista.
- **As conversas salvas continuam lá.** Enquanto só existe o "oi" desta visita, o histórico abre na lista de conversas.
- **O chat conecta em paralelo.** Uma rede lenta não atrasa o balão.
- **O nome é "Sato Agents"**, como o endereço. O repositório continua `sato-agents-lab`.
- **O robô a giz é o ícone.** `tools/build-site-icons.mjs` desenha tudo a partir dos traços da abertura
  (`chalk-robot.js`). A aba usa um desenho simplificado, só capuz e visor, porque o giz some em 16 px.
- **A imagem de compartilhamento não leva versão no caminho**: a rota versionada responde 404 depois de outro deploy.

Substitui do ADR 0051 a regra "quem já tem conversa salva entra direto".

## Consequências

Quem volta dá um toque a mais. Mudar o desenho da abertura pede rodar o script dos ícones de novo.

## Alternativas consideradas

- Pular o "oi" depois de alguns dias ou uma vez por sessão: volta a mostrar tudo direto, que é a queixa.
- Usar o giz completo também em 16 px: vira ruído.

## Revisitar quando

Visitantes frequentes acharem o toque inicial cansativo.
