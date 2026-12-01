"""Base de carreira do Léo: fatos escritos por ele, com fonte, autoria e visibilidade.

Diferente do RAG do GitHub (fato observado), aqui tudo é relato do próprio Léo. Por isso
cada item aponta a fonte de onde veio, a autoria de cada entrega fica explícita e as
ressalvas ("não foi promoção") ficam presas ao fato, não soltas no prompt.

Arquivos (fora do repo, que é público): `config.KNOWLEDGE_DIR/carreira/`
- `carreira.json`: versão vigente, validada por `validate()`.
- `fontes/`: documentos brutos (currículo, textos), nunca editados.
- `historico/`: versões anteriores do `carreira.json`, guardadas a cada importação.

Formato: docs/base-de-conhecimento.md.
"""
import json
import re

from . import config

SCHEMA = 'carreira/1'
_DATE = re.compile(r'^\d{4}(?:-\d{2})?$')
# Campos que, juntos, identificam um item de lista no diff (ex.: empresa + cargo).
_IDENTITY = ('id', 'organization', 'role', 'title', 'name', 'institution')


def career_path():
    return config.KNOWLEDGE_DIR / 'carreira' / 'carreira.json'


def load(path=None):
    """Carreira vigente, ou None se ainda não existe ou está inválida."""
    try:
        data = json.loads((path or career_path()).read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return None
    return data if isinstance(data, dict) and not validate(data) else None


def _date(value, where, errors, nullable=False):
    if value is None and nullable:
        return
    if not isinstance(value, str) or not _DATE.match(value):
        errors.append(f'{where}: data deve ser AAAA ou AAAA-MM, veio {value!r}')


def _sources(item, where, known, errors):
    for source in item.get('sources', []):
        if source not in known:
            errors.append(f'{where}: fonte {source!r} não está em "sources"')


def validate(data):
    """Lista de erros; vazia quando o documento pode ser usado."""
    errors = []
    if data.get('schema') != SCHEMA:
        return [f'schema deve ser {SCHEMA!r}']
    if not re.match(r'^\d{4}-\d{2}-\d{2}$', str(data.get('updated', ''))):
        errors.append('updated deve ser AAAA-MM-DD')
    known = set()
    for index, source in enumerate(data.get('sources') or []):
        if not source.get('id') or source['id'] in known:
            errors.append(f'sources[{index}]: id ausente ou repetido')
        known.add(source.get('id'))
        if not source.get('description'):
            errors.append(f'sources[{index}]: falta description')
    if not known:
        errors.append('sources: pelo menos uma fonte')
    person = data.get('person') or {}
    if not person.get('name'):
        errors.append('person.name é obrigatório')
    if not isinstance(person.get('private', {}), dict):
        errors.append('person.private deve ser objeto')
    for i, job in enumerate(data.get('experience') or []):
        where = f'experience[{i}]'
        if not job.get('organization'):
            errors.append(f'{where}: falta organization')
        _date(job.get('start'), f'{where}.start', errors)
        _date(job.get('end'), f'{where}.end', errors, nullable=True)
        _sources(job, where, known, errors)
        if not job.get('roles'):
            errors.append(f'{where}: pelo menos um cargo em roles')
        for j, role in enumerate(job.get('roles') or []):
            if not role.get('title'):
                errors.append(f'{where}.roles[{j}]: falta title')
            _date(role.get('start'), f'{where}.roles[{j}].start', errors)
            _date(role.get('end'), f'{where}.roles[{j}].end', errors, nullable=True)
            for k, front in enumerate(role.get('fronts') or []):
                fwhere = f'{where}.roles[{j}].fronts[{k}]'
                if not front.get('name'):
                    errors.append(f'{fwhere}: falta name')
                authorship = front.get('authorship')
                if not isinstance(authorship, dict) or not authorship.get('leo'):
                    errors.append(f'{fwhere}: authorship.leo diz o que o Léo fez; obrigatório')
                _sources(front, fwhere, known, errors)
    for i, school in enumerate(data.get('education') or []):
        if not school.get('institution') or not school.get('degree'):
            errors.append(f'education[{i}]: institution e degree são obrigatórios')
        _sources(school, f'education[{i}]', known, errors)
    for i, cert in enumerate(data.get('certificates') or []):
        if not cert.get('title') or not cert.get('issuer'):
            errors.append(f'certificates[{i}]: title e issuer são obrigatórios')
    return errors


# Nomes em português na projeção: o modelo do chat confundia `authorship.others` e
# respondia que a autoria "não estava especificada" (teste de 2026-11-30).
_AUTHORSHIP = {'leo': 'feito_pelo_leo', 'team': 'entregue_pelo_time', 'others': 'feito_por_outras_pessoas'}


def _text(value):
    """Lista de frases vira um texto só: um nível a menos de aninhamento no contexto."""
    return ' '.join(str(item) for item in value) if isinstance(value, list) else value


def _front(front):
    result = {key: _text(value) for key, value in front.items() if key not in ('authorship', 'sources')}
    authorship = front.get('authorship') or {}
    result['autoria'] = {_AUTHORSHIP.get(key, key): _text(value) for key, value in authorship.items()}
    return result


def owner_profile(data=None):
    """Projeção no formato que o chat já usa (`owner_profile`). Nunca inclui contato privado.

    `birth_date` sai daqui para o chat privado decidir; o público (sato_agent) já a descarta.
    """
    data = data if data is not None else load()
    if not data:
        return None
    person = data.get('person', {})
    links = person.get('links', {})
    experience = []
    for job in data.get('experience', []):
        for role in job.get('roles', []):
            experience.append({
                'organization': job['organization'],
                'context': job.get('context'),
                'role': role['title'],
                'start': role.get('start'),
                'end': role.get('end'),
                'description': role.get('summary') or job.get('summary'),
                'frentes': [_front(front) for front in role.get('fronts', [])],
                'ressalvas': role.get('caveats', []) + job.get('caveats', []),
                'technologies': role.get('technologies') or job.get('technologies', []),
            })
    profile = {
        'name': person.get('name'),
        'website': links.get('website'),
        'linkedin': links.get('linkedin'),
        'github': links.get('github'),
        'location': person.get('location'),
        'objective': person.get('objective'),
        'languages': person.get('languages', []),
        'bio': data.get('bio'),
        'skills': data.get('skills', {}),
        'experience': experience,
        'education': data.get('education', []),
        'certificates': data.get('certificates', []),
        'projects': data.get('projects', []),
        'ressalvas': data.get('caveats', []),
        'birth_date': person.get('private', {}).get('birth_date'),
        'sources': {'carreira': f"Base de carreira informada pelo próprio Léo, atualizada em {data.get('updated')}"},
    }
    return {key: value for key, value in profile.items() if value not in (None, '', [], {})}


def _flatten(value, prefix='', out=None, private=False):
    out = {} if out is None else out
    if isinstance(value, dict):
        for key, item in value.items():
            _flatten(item, f'{prefix}.{key}' if prefix else key, out, private or key == 'private')
    elif isinstance(value, list) and value and all(isinstance(item, dict) for item in value):
        seen = set()
        for index, item in enumerate(value):
            name = ' / '.join(str(item[key]) for key in _IDENTITY if item.get(key)) or str(index)
            name = f'{name} #{index}' if name in seen else name
            seen.add(name)
            _flatten(item, f'{prefix}[{name}]', out, private)
    else:
        out[prefix] = '(privado)' if private else value
    return out


def diff(old, new):
    """Linhas legíveis do que muda de `old` para `new`. Valores privados aparecem mascarados."""
    before, after = _flatten(old or {}), _flatten(new)
    lines = []
    for key in sorted(set(before) | set(after)):
        if key not in before:
            lines.append(f'+ {key}: {after[key]}')
        elif key not in after:
            lines.append(f'- {key}: {before[key]}')
        elif before[key] != after[key]:
            lines.append(f'~ {key}: {before[key]} -> {after[key]}')
    return lines
