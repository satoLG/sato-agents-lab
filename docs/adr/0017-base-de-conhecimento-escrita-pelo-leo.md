# 0017. Base de conhecimento escrita pelo Léo, com fonte, autoria e diff aprovado

- Status: Aceito
- Data: 2026-11-30

## Contexto
O que os agentes sabiam do Léo fora do GitHub era um `owner-profile.json` montado à mão: cargos
genéricos, sem autoria e sem saber de onde veio cada frase. O currículo novo e um texto detalhado
trouxeram cargos diferentes, frentes de trabalho e ressalvas ("o motor de cálculos não foi ele", "não
foi promoção"). O RAG do GitHub não serve de modelo: ele copia fatos observados, enquanto carreira e
ideias são relatos que mudam e se contradizem. O repo é público.

## Decisão
- Base `carreira` em JSON validado (`carreira/1`, `hermes_dashboard/knowledge.py`), fora do repo, em
  `~/hermes-private-context/knowledge/carreira/`.
- Cada item cita fontes registradas; cada frente diz o que o Léo fez (`authorship.leo`, obrigatório),
  o que foi do time e o que foi de outras pessoas. Ressalvas ficam no próprio cargo (`caveats`).
- Entrada só por `tools/import_knowledge.py`: mostra o diff e não grava sem `--apply`; ao gravar,
  guarda as fontes brutas com sha256 e arquiva a versão anterior. Fonte mais nova ganha conflito.
- O chat lê a base pela mesma projeção `owner_profile` de antes; sem base válida, volta ao arquivo
  antigo. Contato privado nunca entra na projeção.

## Consequências
- O modelo recebe autoria e ressalvas junto com cada fato; dá para medir alucinação contra um gabarito.
- Atualizar exige um passo a mais (montar o JSON e revisar o diff), em troca de rastreabilidade.
- Uma frente em que o documento não separa a parte individual fica registrada como entrega do time.
- O contexto da pergunta de carreira cresce (~14 mil caracteres); cabe no limite do chat.

## Alternativas consideradas
- Indexar o currículo direto no RAG em pedaços: perde autoria e ressalvas, e o trecho certo pode não
  ser recuperado.
- Editar o `owner-profile.json` antigo: sem procedência, sem histórico, sem validação.
- Guardar no repo: o repo é público e a base tem dados privados.

## Revisitar quando
O JSON passar de ~40 mil caracteres (indexar por frente no RAG em vez de mandar inteiro), ou quando a
base `pessoal` precisar de outro formato.
