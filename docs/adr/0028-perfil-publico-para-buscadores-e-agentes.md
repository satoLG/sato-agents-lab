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

- `/sobre`: página HTML renderizada no servidor, com JSON-LD `ProfilePage` + `Person`
  (`sameAs` LinkedIn/GitHub/portfólio, `knowsAbout`, cargo atual) e links `rel="me"`.
- `/llms.txt` (resumo no formato llmstxt.org) e `/llms-full.txt` (perfil completo em Markdown,
  com o que o Léo fez em cada frente).
- `/robots.txt` liberando tudo menos áreas privadas e APIs, apontando o `/sitemap.xml`.
- Home: meta description, Open Graph, o mesmo JSON-LD, `<link rel="alternate" type="text/markdown">`
  `<link rel="author">` e, só para quem não roda JavaScript, um link para `/sobre` no `<noscript>`.
  A home continua sem links visíveis para outras páginas.

Campos públicos = os do chat público (`sato_agent.context`) menos `ressalvas` (instruções ao
modelo) e fontes. Nunca contato privado nem data de nascimento. Por frente, só o que o próprio
Léo fez: o trabalho de outras pessoas não vira mérito dele.

## Consequências

- Atualizar a base de carreira atualiza as quatro saídas sem deploy.
- `llms.txt` é convenção nova: não há garantia de que os crawlers leiam. O que pesa de verdade é
  a página `/sobre` em HTML e o JSON-LD.
- A Cloudflare pode acrescentar comentários ao `robots.txt` (sinais de conteúdo); as regras são
  as nossas.

## Revisitar quando

Se ferramentas de recrutamento passarem a consultar agentes diretamente (MCP, A2A), abrir o
Sato Agent como ferramenta para outros agentes.
