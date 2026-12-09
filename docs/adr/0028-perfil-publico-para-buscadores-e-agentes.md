# 0028. Perfil público para buscadores e agentes de IA

- Status: Aceito
- Data: 2026-12-08

## Contexto

Recrutadores usam cada vez mais LLMs com busca (ChatGPT, Perplexity, Claude) e ferramentas
de sourcing que leem a web aberta. Vista por um robô sem JavaScript, a home entregava ~1.000
caracteres de botões e nada sobre o Léo: sem `robots.txt` próprio, sem `sitemap.xml`, sem
`llms.txt`, sem dados estruturados, sem meta description. A carreira só aparecia conversando
com o Sato Agent, e robô não conversa com chat.

## Decisão

Publicar a mesma carreira que o chat público já mostra em formatos que robôs leem, gerados a
cada pedido da base de carreira (`knowledge.owner_profile`), em `hermes_dashboard/public_profile.py`:

Nada disso aparece no site: a ideia da página é falar pelo chat (decisão do Léo).

- Home: meta description, Open Graph, JSON-LD `ProfilePage` + `Person` (`sameAs` LinkedIn, GitHub e
  portfólio, `knowsAbout`, cargo atual), `<link rel="alternate" type="text/markdown">` e o perfil em
  texto dentro de `<noscript>`, para quem lê o HTML sem rodar JavaScript.
- `/llms.txt` (resumo no formato llmstxt.org) e `/llms-full.txt` (perfil completo em Markdown).
- `/robots.txt` liberando tudo menos áreas privadas e APIs, apontando o `/sitemap.xml`.

Não há página de perfil para pessoas.

Campos públicos = os do chat público (`sato_agent.context`) menos `ressalvas` (instruções ao
modelo) e fontes. Nunca contato privado nem data de nascimento. De cada frente saem só o nome e o
que o próprio Léo fez: problema e solução descrevem sistemas do empregador por dentro e ficariam
indexados e copiados por terceiros.

## Consequências

- Atualizar a base de carreira atualiza todas as saídas sem deploy.
- `llms.txt` é convenção nova: não há garantia de que os crawlers leiam. O que pesa de verdade é
  o texto no HTML da home e o JSON-LD. Buscador que roda JavaScript (Google)
  ignora o `<noscript>` e fica com o JSON-LD e a descrição.
- A Cloudflare pode acrescentar comentários ao `robots.txt` (sinais de conteúdo); as regras são
  as nossas.

## Revisitar quando

Se ferramentas de recrutamento passarem a consultar agentes diretamente (MCP, A2A), abrir o
Sato Agent como ferramenta para outros agentes.
