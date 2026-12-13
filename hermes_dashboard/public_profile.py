"""Perfil público do Léo para buscadores e agentes de IA (ADR 0028).

O chat da home já mostra a carreira a qualquer visitante, mas só conversando: robô de
busca e LLM leem HTML e texto, não chat. Esta camada publica os mesmos fatos públicos
em formatos que eles leem, sem nada visível no site: texto em `<noscript>` na home,
`/llms.txt`, `/llms-full.txt` e JSON-LD.

Mesmos campos que `sato_agent.context` entrega ao chat público, menos `ressalvas`
(instruções para o modelo, não biografia) e fontes privadas. Nunca contato privado
nem data de nascimento. De cada frente de trabalho saem só o nome e o que o Léo fez: o
problema e a solução descrevem sistemas do empregador por dentro e não são indexados.
"""
from . import knowledge, portfolio

SITE = 'https://satoagents.dev.br'
FIELDS = ('name', 'website', 'linkedin', 'github', 'location', 'objective', 'languages', 'bio', 'skills',
          'experience', 'education', 'certificates', 'projects')


def profile():
    data = knowledge.owner_profile() or {}
    result = {key: data[key] for key in FIELDS if data.get(key)}
    result['experience'] = [{key: value for key, value in job.items() if key != 'ressalvas'}
                            for job in result.get('experience', [])]
    result['updated'] = (data.get('sources') or {}).get('carreira', '').rsplit(' ', 1)[-1] or None
    return result


def period(item):
    start = item.get('start') or item.get('start_year')
    end = item.get('end') or item.get('end_year')
    if not start:
        return ''
    return f'{start} – {end or "atual"}'


def _done_by_leo(front):
    return (front.get('autoria') or {}).get('feito_pelo_leo')


def links(p):
    return [(label, p[key]) for key, label in (('linkedin', 'LinkedIn'), ('github', 'GitHub'),
                                                ('website', 'Portfólio')) if p.get(key)]


def role_line(p):
    roles = p.get('experience') or []
    current = next((job for job in roles if not job.get('end')), roles[0] if roles else None)
    title = f"{current['role']}, {current['organization']}" if current else 'Desenvolvedor de software'
    return title + (f", {p['location']}" if p.get('location') else '')


def headline(p):
    return f"{p.get('name', 'Léo Sato')}: {role_line(p)}"


def when(item):
    """Período entre parênteses, ou nada quando a base não traz datas."""
    text = period(item)
    return f' ({text})' if text else ''


def llms_txt(p=None):
    """Resumo curto no formato llmstxt.org: título, resumo em citação, seções de links."""
    p = profile() if p is None else p
    lines = [f"# {p.get('name', 'Léo Sato')}", '', f'> {headline(p)}.']
    if p.get('bio'):
        lines += ['', p['bio']]
    if p.get('skills'):
        lines += ['', '## Habilidades', '']
        lines += [f'- {area}: {", ".join(items)}' for area, items in p['skills'].items()]
    if p.get('experience'):
        lines += ['', '## Experiência recente', '']
        lines += [f"- {job['role']}, {job['organization']}{when(job)}" for job in p['experience'][:4]]
    lines += ['', '## Mais', '',
              f'- [Perfil completo]({SITE}/llms-full.txt): experiência com o que o Léo fez em cada projeto, '
              'formação e certificados',
              f'- [Converse com o Sato Agent]({SITE}/): chat que responde sobre a carreira do Léo']
    lines += [f'- [{label}]({url})' for label, url in links(p)]
    return '\n'.join(lines) + '\n'


def llms_full_txt(p=None):
    p = profile() if p is None else p
    lines = [f"# {p.get('name', 'Léo Sato')}", '', f'> {headline(p)}.']
    if p.get('updated'):
        lines += ['', f"Fonte: base de carreira mantida pelo próprio Léo, atualizada em {p['updated']}."]
    for label, url in links(p):
        lines.append(f'- {label}: {url}')
    if p.get('bio'):
        lines += ['', '## Sobre', '', p['bio']]
    if p.get('objective'):
        lines += ['', '## Objetivo', '', p['objective']]
    if p.get('languages'):
        lines += ['', '## Idiomas', '', ', '.join(p['languages'])]
    if p.get('skills'):
        lines += ['', '## Habilidades', '']
        lines += [f'- {area}: {", ".join(items)}' for area, items in p['skills'].items()]
    if p.get('experience'):
        lines += ['', '## Experiência']
        for job in p['experience']:
            lines += ['', f"### {job['role']}, {job['organization']}{when(job)}"]
            if job.get('description'):
                lines += ['', job['description']]
            for front in job.get('frentes', []):
                lines += ['', f"- **{front.get('name', 'Projeto')}**"]
                if _done_by_leo(front):
                    lines.append(f'  - Feito pelo Léo: {_done_by_leo(front)}')
            if job.get('technologies'):
                lines += ['', f"Tecnologias: {', '.join(job['technologies'])}"]
    if p.get('education'):
        lines += ['', '## Formação', '']
        lines += [f"- {e.get('degree')}{' em ' + e['field'] if e.get('field') else ''}, {e['institution']}{when(e)}"
                  for e in p['education']]
    if p.get('certificates'):
        lines += ['', '## Certificados', '']
        lines += [f"- {c['title']}, {c['issuer']}" + (f" ({c['issued']})" if c.get('issued') else '')
                  for c in p['certificates']]
    lines += ['', '## Entregas', '', portfolio.entregas_markdown(),
              '', '## Experimentos de tecnologia', '']
    lines += [f"- {item['name']}: {item['pt']}" for item in portfolio.EXPERIMENTOS]
    if p.get('projects'):
        lines += ['', '## Projetos', '']
        for project in p['projects']:
            name = project.get('name') or project.get('title') if isinstance(project, dict) else str(project)
            text = project.get('summary') or project.get('description') if isinstance(project, dict) else ''
            lines.append(f'- {name}' + (f': {text}' if text else ''))
    return '\n'.join(lines) + '\n'


def json_ld(p=None):
    """schema.org ProfilePage + Person: buscadores ligam o site ao LinkedIn e ao GitHub por `sameAs`."""
    p = profile() if p is None else p
    roles = p.get('experience') or []
    current = next((job for job in roles if not job.get('end')), None)
    person = {
        '@type': 'Person',
        '@id': f'{SITE}/#leo',
        'name': p.get('name', 'Léo Sato'),
        'alternateName': 'Léo Sato',
        'url': f'{SITE}/',
        'sameAs': [url for _, url in links(p)],
        'description': p.get('bio'),
        'knowsAbout': [skill for items in (p.get('skills') or {}).values() for skill in items],
        'knowsLanguage': p.get('languages') or None,
        'jobTitle': current['role'] if current else None,
        'worksFor': {'@type': 'Organization', 'name': current['organization']} if current else None,
        'address': {'@type': 'PostalAddress', 'addressLocality': p['location']} if p.get('location') else None,
        'alumniOf': [{'@type': 'EducationalOrganization', 'name': e['institution']}
                     for e in p.get('education', [])] or None,
    }
    person = {key: value for key, value in person.items() if value}
    page = {'@context': 'https://schema.org', '@type': 'ProfilePage', 'url': f'{SITE}/', 'mainEntity': person}
    if p.get('updated'):
        page['dateModified'] = p['updated']
    return page


def description(p=None):
    p = profile() if p is None else p
    return f'{headline(p)}. Converse com o Sato Agent sobre a experiência, os projetos e a formação do Léo.'


ROBOTS = f"""User-agent: *
Allow: /
Disallow: /api/
Disallow: /dashboard
Disallow: /kanbagent
Disallow: /login

Sitemap: {SITE}/sitemap.xml
"""

SITEMAP_PATHS = ('/', '/llms.txt', '/llms-full.txt', '/fluxos')


def sitemap(updated=None):
    stamp = f'<lastmod>{updated}</lastmod>' if updated else ''
    urls = ''.join(f'<url><loc>{SITE}{path}</loc>{stamp}</url>' for path in SITEMAP_PATHS)
    return ('<?xml version="1.0" encoding="UTF-8"?>'
            f'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>')
