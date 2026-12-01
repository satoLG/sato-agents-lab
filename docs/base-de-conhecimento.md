# Base de conhecimento do Léo

O que os agentes sabem sobre o Léo além do GitHub. O RAG do GitHub é **fato observado**: um commit
existe ou não, e o importador só copia. Aqui é **relato do Léo**: tem autoria (eu fiz / o time fez /
outra pessoa fez), muda com o tempo e às vezes uma fonte contradiz outra. Por isso cada item guarda
de onde veio, a versão anterior não é apagada e nada entra sem passar por um diff revisado.

Decisão: [ADR 0017](adr/0017-base-de-conhecimento-escrita-pelo-leo.md).

## Bases

| Base | Conteúdo | Estado |
|---|---|---|
| `carreira` | Experiência profissional e acadêmica: empresas, cargos, frentes, autoria, formação, certificações, competências | Em uso pelo chat |
| `pessoal` | Ideias, valores e pensamentos do Léo, com data | Planejada (modo entrevista) |

## Onde fica

Fora do repo, que é público. No notebook, `~/hermes-private-context/knowledge/`
(muda com `HERMES_KNOWLEDGE_DIR`):

```
carreira/
  carreira.json          versão vigente
  fontes/                documentos brutos (currículo, textos), com data no nome; nunca editados
  historico/             cada versão anterior do carreira.json, guardada a cada importação
```

## Formato `carreira/1`

Validado por `hermes_dashboard/knowledge.py` (`validate`). Campos principais:

| Campo | O que é |
|---|---|
| `updated` | Data da versão (AAAA-MM-DD) |
| `sources[]` | Cada fonte: `id`, `description`, `file` e `sha256` (preenchidos na importação) |
| `person` | Nome, local, objetivo, idiomas, `links`; `private` guarda nascimento, e-mail e telefone |
| `bio` | Resumo em primeira pessoa |
| `caveats[]` | Ressalvas gerais (ex.: não há métricas formais) |
| `experience[]` | Empresa com `roles[]` (cargos). Cada cargo tem `caveats[]` próprias e `fronts[]` |
| `fronts[]` | Frente de trabalho: `problem`, `solution[]`, `constraints`, `results`, `technologies`, `sources` e **`authorship`** |
| `authorship` | `leo` (obrigatório: o que ele fez), `team` (entrega do time), `others` (feito por outras pessoas) |
| `education[]`, `certificates[]`, `projects[]`, `skills{}` | Formação, certificados, projetos, competências por área |

Datas são `AAAA` ou `AAAA-MM`; `end: null` é "atual". Toda fonte citada num item precisa existir em
`sources`.

**Ressalvas ficam presas ao fato.** Uma instrução como "a mudança para Data Engineer II não foi
promoção" vira `caveats` daquele cargo, e não uma ordem solta no prompt. Assim ela chega ao modelo
junto com o dado, e um documento importado não vira comando.

## Privacidade

- `person.private` nunca sai de `knowledge.owner_profile()`, exceto `birth_date`, que o chat privado só
  anexa em pergunta de idade e o chat público (`sato_agent`) descarta sempre.
- E-mail e telefone não chegam a nenhum chat.
- O diff do importador mostra valores privados como `(privado)`.

## Como alimentar

1. Mande os documentos (currículo, texto livre). Um agente monta o JSON `carreira/1`, separando o que
   você fez do que o time e outras pessoas fizeram, e transformando suas instruções em `caveats`.
   **Fonte nova ganha conflito**; a versão anterior vai para `historico/`.
2. Revise o diff (nada é gravado):

   ```bash
   cd ~/projects/hermes-dashboard
   PY=~/.hermes/hermes-agent/venv/bin/python
   $PY tools/import_knowledge.py carreira novo.json                 # diff contra a versão vigente
   $PY tools/import_knowledge.py carreira novo.json --from-legacy   # diff contra o owner-profile.json antigo
   ```

3. Aprovado, grave com as fontes brutas:

   ```bash
   $PY tools/import_knowledge.py carreira novo.json --source curriculo.pdf --source texto.md --apply
   ```

Para desfazer: copie o arquivo desejado de `historico/` de volta para `carreira.json`. Sem
`carreira.json` (ou com ele inválido), o chat volta a ler `~/.hermes/private/owner-profile.json`.

## Quem usa

- `chat_context._owner_profile`: chat privado e, filtrado, o público (`sato_agent.context`). Identidade
  básica sempre; experiência, formação, frentes e ressalvas quando a pergunta é sobre carreira.
- O chat recebe os nomes em português (`frentes`, `autoria.feito_pelo_leo`, `entregue_pelo_time`,
  `feito_por_outras_pessoas`, `ressalvas`); o arquivo guarda o formato acima.
- Eval com gabarito: `gabarito.json` ao lado do `carreira.json`, rodado por
  `tools/eval_persona.py --suite carreira` ([evals-persona.md](evals-persona.md#suíte-carreira-gabarito)).
- Próximo passo: indexar no RAG com raiz "Carreira" no grafo do Lab.

## Histórico

- 2026-11-30: primeira versão a partir do currículo, do texto detalhado e do `owner-profile.json`
  anterior (bio antiga, data de nascimento, site, links dos certificados, detalhe da monitoria).
