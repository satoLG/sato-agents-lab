# 0043. No PR rodam os testes essenciais da cena; na `main`, todos

- Status: Aceito
- Data: 2026-12-27

## Contexto

O CI desenha a cena 3D por software, sem placa de vídeo. Todo PR rodava os cerca de 50 testes de cena em dois jobs, por
mais de 6 minutos, e parava na primeira falha, escondendo as outras. Um limite antigo da floresta, escrito à mão no
teste, deixou a `main` vermelha desde que o mapa cresceu.

Medindo, boa parte do tempo nem era teste: cada página com animação esperava os 10 s da chegada do robô e, logo depois,
a preparação dos outros cenários em segundo plano, que trava uma placa simulada.

## Decisão

- **No PR**: interface e chat inteiros, mais os testes de cena marcados com `@smoke`: os que dizem se cada cenário, cada
  jogo, a chegada, a fenda, o controle no celular e o visual anime funcionam.
- **Na `main`, à mão (`workflow_dispatch`) e quando mudam os fixtures, a configuração do Playwright ou os workflows**:
  todos os testes de cena.
- Só o teste da chegada assiste à chegada. Os outros entram no fim dela, sem a preparação em segundo plano
  (`tests/browser/fixtures.cjs`).
- Limite que depende do mapa vem do próprio mapa, não de um número copiado para o teste.
- O CI para depois de cinco falhas, não da primeira.

## Alternativas consideradas

- Apagar os testes pesados: perderia regressões reais de fenda, jogos e câmera.
- Rodar tudo em todo PR com mais jobs: gasta mais máquina para confirmar o que quase nunca muda.
- Rodar a cena só quando os arquivos dela mudam: quase todo PR daqui mexe na cena.

## Consequências

- Uma regressão fina de animação pode aparecer só depois do merge, na `main`. Quem mexe em fenda, jogos ou câmera roda
  `npm run test:browser -- --project=scenes` antes, ou dispara o workflow no branch.
- Cenário ou jogo novo ganha um teste `@smoke`.
- Nenhum teste de navegador, fora o da chegada, cobre a preparação dos cenários em segundo plano.

## Revisitar quando

Uma regressão escapar para a `main` por não ser `@smoke`, ou o CI ganhar placa de vídeo.
