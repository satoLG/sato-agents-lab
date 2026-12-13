# 0029. Entregas e experimentos curados pelo Léo

- Status: Aceito
- Data: 2026-12-12

## Contexto

O atalho "No que ele tem trabalhado?" listava os três repositórios públicos com mudança mais
recente no RAG. Assim, o que aparecia como trabalho do Léo dependia do último commit: um jogo
feito para aprender three.js podia vir antes do próprio home lab, e o ABE, que é privado, nunca
aparecia. O modelo do chat também não tinha como saber o que é produto e o que é estudo.

## Decisão

O Léo decide o que é entrega. A lista fica em `hermes_dashboard/portfolio.py`:

- **Entregas** (Sato Agents Lab, Biscoidino, ABE, system_design_me): aparecem como projetos, com
  resumo e link. Repositório privado entra pelo site, nunca pelo endereço do GitHub.
- **Experimentos** (o resto): aparecem numa frase, cada um pela tecnologia que exercita.

O atalho do chat e o `/llms-full.txt` leem dessa lista. O contexto do chat público recebe
`portfolio` sempre que a pergunta traz algum contexto, junto com a regra de apresentar entregas
primeiro e nunca tratar experimento como produto entregue.

## Consequências

- Projeto novo só vira entrega quando entra na lista (um PR). O RAG continua indexando tudo e
  respondendo perguntas sobre qualquer repositório.
- Os links de system_design_me e ABE usam os nomes novos dos repositórios (`system-design-me` e
  `abe`); antes da renomeação no GitHub, o link de system_design_me ainda não abre.

## Revisitar quando

Se a lista passar a mudar com frequência, mover para a base de carreira (ADR 0017), com o campo
de tipo em `projects[]`.
