"""Entregas e experimentos do Léo: o que é projeto e o que é estudo de tecnologia (ADR 0029).

Decisão do Léo (2026-12-12): quatro trabalhos são entregas e aparecem como projetos. O resto
existe para aprender uma tecnologia e entra como experimento, citado pela tecnologia que exercita.
O RAG continua indexando tudo; esta lista só decide como o Sato Agent apresenta cada um.

Fatos públicos. Repositório privado entra pelo site, nunca pelo endereço do GitHub.
"""

ENTREGAS = (
    {
        'name': 'Sato Agents Lab',
        'repo': 'satoLG/sato-agents-lab',
        'url': 'https://github.com/satoLG/sato-agents-lab',
        'pt': 'Home lab de IA com um agente próprio: RAG dos repositórios, este chat com o robô 3D e um '
              'kanban onde um time de agentes leva ideias até o pull request.',
        'en': 'AI home lab around his own agent: RAG over his repositories, this chat with the 3D robot '
              'and a kanban where a team of agents takes ideas to a pull request.',
    },
    {
        'name': 'Biscoidino',
        'repo': 'satoLG/biscoidino',
        'url': 'https://biscoidino.com.br',
        'pt': 'Site da marca de biscoitos amanteigados, com loja, API própria em FastAPI com Mercado Pago '
              'e um jogo do dino.',
        'en': 'Website for a butter cookie brand, with a store, its own FastAPI backend with Mercado Pago '
              'and a dino game.',
    },
    {
        'name': 'ABE (Autismo Baseado em Evidências)',
        'repo': 'satoLG/abe',
        'url': 'https://autismo-ciencia.vercel.app',
        'pt': 'Catálogo de evidências científicas sobre autismo para pais e professores, com graduação de '
              'evidência e um agente pesquisador que propõe novas fontes para revisão.',
        'en': 'Catalog of scientific evidence on autism for parents and teachers, with evidence grading '
              'and a research agent that proposes new sources for review.',
    },
    {
        'name': 'system_design_me',
        'repo': 'satoLG/system-design-me',
        'url': 'https://github.com/satoLG/system-design-me',
        'pt': 'Plugin do Claude para treinar entrevista de system design, com entrevistador animado, '
              'rodadas de requisitos e avaliação por rubrica.',
        'en': 'Claude plugin to practice system design interviews, with an animated interviewer, '
              'requirement rounds and rubric-based grading.',
    },
)

EXPERIMENTOS = (
    {'name': 'Defend the Crystal', 'repo': 'satoLG/defend_the_crystal',
     'pt': 'three.js e multiplayer com servidor autoritativo', 'en': 'three.js and authoritative-server multiplayer'},
    {'name': 'Stick Figure Pwnage Tribute', 'repo': 'satoLG/stick_figure_pwnage_tribute',
     'pt': 'animação e áudio gerados por código', 'en': 'animation and audio generated in code'},
    {'name': 'Walking Trainer', 'repo': 'satoLG/trystero_walking_pkmn_trainer',
     'pt': 'multiplayer P2P com WebRTC', 'en': 'P2P multiplayer with WebRTC'},
    {'name': 'Portfólio leosato.dev.br', 'repo': 'satoLG/the_island',
     'pt': 'cena 3D com shaders próprios', 'en': '3D scene with custom shaders'},
    {'name': 'City of God Flight', 'repo': 'satoLG/city_of_god_flight',
     'pt': 'Unity exportado para WebGL', 'en': 'Unity exported to WebGL'},
    {'name': 'Super Roblox Galaxy', 'repo': 'satoLG/super-roblox-galaxy',
     'pt': 'Roblox com Luau e Rojo', 'en': 'Roblox with Luau and Rojo'},
)


def entregas_markdown(lang='pt'):
    return '\n'.join(f"- **{item['name']}**: {item[lang]} [{'See it' if lang == 'en' else 'Ver projeto'}]({item['url']})"
                     for item in ENTREGAS)


def experimentos_frase(lang='pt'):
    parts = ', '.join(f"{item['name']} ({item[lang]})" for item in EXPERIMENTOS)
    if lang == 'en':
        return f'He also builds smaller experiments to learn technologies: {parts}.'
    return f'Ele também faz experimentos menores para aprender tecnologias: {parts}.'


def facts():
    """O que o modelo do chat público recebe: entregas com link e experimentos pela tecnologia."""
    return {
        'entregas': [{'nome': item['name'], 'link': item['url'], 'resumo': item['pt']} for item in ENTREGAS],
        'experimentos': [{'nome': item['name'], 'tecnologia': item['pt']} for item in EXPERIMENTOS],
        'como_apresentar': 'Entregas são os projetos do Léo. Experimentos servem para aprender uma tecnologia: '
                           'cite pela tecnologia que exercitam e não os apresente como produto entregue.',
    }
