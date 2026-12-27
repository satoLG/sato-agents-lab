import json
from datetime import datetime, timezone

from hermes_dashboard import chat_context, config


REAL_FILTER = chat_context.public_only


def test_only_public_repositories_reach_visitors(vm, monkeypatch):
    monkeypatch.setattr(chat_context, 'public_only', REAL_FILTER)
    docs = [{'repo': 'satoLG/aberto', 'type': 'readme', 'title': 'aberto', 'preview': 'token=private-token'},
            {'repo': 'satoLG/fechado', 'type': 'readme', 'title': 'fechado', 'preview': 'segredo'}]
    monkeypatch.setattr(chat_context.rag, 'catalog', lambda **_: {'total': 2, 'docs': docs})
    monkeypatch.setattr(chat_context.rag, 'search', lambda q, limit=8: [
        {**doc, 'url': 'https://github.com/' + doc['repo']} for doc in docs])
    question = 'Quais repositórios e design patterns no GitHub?'
    # Sem a lista gravada pelo sync, nada passa.
    assert 'fechado' not in json.dumps(chat_context.collect(question))
    assert chat_context.collect(question)['rag']['total'] == 0
    state = config.HERMES_HOME / 'rag_commit_state'
    state.mkdir(parents=True)
    (state / 'public_repos.json').write_text(json.dumps(['satoLG/aberto']))
    data = chat_context.collect(question)['rag']
    text = json.dumps(data)
    assert data['total'] == 1 and 'satoLG/aberto' in text
    assert 'fechado' not in text and 'private-token' not in text
    assert [hit['repo'] for hit in data['pattern_search']['hits']] == ['satoLG/aberto']


def test_unavailable_index_is_explicit(vm, monkeypatch):
    def unavailable(*_, **__):
        raise OSError('source is offline')
    monkeypatch.setattr(chat_context.rag, 'catalog', unavailable)
    data = chat_context.collect('Quais repositórios no GitHub?')
    assert data['rag']['error'] == 'Fonte indisponível'


def test_commit_ranking_counts_entire_catalog_and_deduplicates_urls():
    docs = [{'id': str(i), 'type': 'commit', 'repo': 'satoLG/a',
             'title': f'Commit {i}: historical change', 'preview': 'message',
             'updated': '2026-09-01T00:00:00Z', 'url': f'https://github.com/satoLG/a/commit/{i}'}
            for i in range(110)]
    docs += [{**docs[0], 'id': 'legacy-id'},
             {**docs[0], 'type': 'pr', 'id': 'pr', 'url': 'pr-url'},
             {**docs[0], 'repo': 'satoLG/b', 'id': 'old', 'url': 'old-url', 'updated': '2015-01-01T00:00:00Z'}]
    summary, matching = chat_context._commit_context(docs, 'Ranking dos commits nos últimos 3 meses',
                                                   datetime(2026, 10, 4, tzinfo=timezone.utc))
    assert summary['indexed_unique_commits'] == 111
    assert summary['matching_commits'] == len(matching) == 110
    assert summary['since'].startswith('2026-07-04')
    assert summary['by_repo'][0]['commit_count'] == 110
    assert len(summary['by_repo'][0]['examples']) == 8
    assert summary['by_repo'][0]['examples_are_partial']


def test_commit_filter_scopes_repository_and_explicit_dates():
    docs = [{'id': repo, 'type': 'commit', 'repo': f'satoLG/{repo}', 'title': 'Commit x',
             'updated': '2026-09-01T12:00:00Z', 'url': repo} for repo in ['portfolio', 'other']]
    summary, matching = chat_context._commit_context(docs, 'commits portfolio entre 2026-09-01 e 2026-09-01')
    assert len(matching) == 1 and summary['selected_repositories'] == ['satoLG/portfolio']


def test_collect_exposes_exact_counts_and_preserves_examples_through_scrubbing(vm, monkeypatch):
    docs = [{'id': str(i), 'type': 'commit', 'repo': 'satoLG/a', 'title': f'Commit {i}',
             'preview': 'Some message', 'updated': '2026-09-01T00:00:00Z', 'url': str(i)} for i in range(20)]
    monkeypatch.setattr(chat_context.rag, 'catalog', lambda **_: {'total': 20, 'docs': docs})
    data = chat_context.collect('Todos os commits')
    assert data['rag']['commit_summary']['matching_commits'] == 20
    assert len(data['rag']['documents']) == 8
    assert data['rag']['documents_are_partial']
    assert data['rag']['commit_summary']['by_repo'][0]['examples'][0]['title'] is not None


def test_ranked_repo_context_uses_only_target_excerpts_and_prioritizes_readme(vm, monkeypatch):
    repos = {'satoLG/portfolio': 4, 'satoLG/defend_the_crystal': 3, 'satoLG/sato-agents-lab': 2}
    docs = [
        {'type': 'commit', 'repo': repo, 'title': f'Commit {i}', 'url': f'{repo}/commit/{i}',
         'preview': 'Me fala sobre o repositório mais commitado e o que ele tem nele'}
        for repo, count in repos.items() for i in range(count)
    ]
    docs += [{'type': 'readme', 'repo': repo, 'title': f'{repo} README'} for repo in repos]
    monkeypatch.setattr(chat_context.rag, 'catalog', lambda **_: {'docs': docs})
    for ordinal in ('segundo', '2º'):
        question = f'Me fala sobre o {ordinal} repositório mais commitado e o que ele tem nele'
        data = chat_context.collect(question)['rag']
        summary = data['commit_summary']
        assert summary['requested_rank'] == 2
        assert summary['ranked_repository']['repo'] == 'satoLG/defend_the_crystal'
        assert summary['ranked_repository']['commit_count'] == 3
        assert summary['indexed_unique_commits'] == 9
        assert summary['by_repo'][0] == {'repo': 'satoLG/portfolio', 'commit_count': 4}
        assert data['documents'][0]['type'] == 'readme'
        assert {doc['repo'] for doc in data['documents']} == {'satoLG/defend_the_crystal'}
    missing = chat_context.collect('Qual o quinto repositório com mais commits?')['rag']
    assert missing['commit_summary']['ranked_repository'] is None
    assert not missing['documents']


def test_qualified_repo_matches_only_its_owner():
    docs = [{'type': 'commit', 'repo': f'{owner}/defend_the_crystal', 'url': f'{owner}/1'}
            for owner in ('satoLG', 'someone-else')]
    for name in ('satoLG/defend_the_crystal', 'https://github.com/satoLG/defend_the_crystal'):
        summary, matches = chat_context._commit_context(docs, f'Veja {name}')
        assert summary['selected_repositories'] == ['satoLG/defend_the_crystal']
        assert len(matches) == 1


def test_follow_up_uses_repository_metadata_and_readme_from_same_ranked_target(vm, monkeypatch):
    docs = [
        {'type': 'commit', 'repo': 'satoLG/portfolio', 'url': f'portfolio/{i}'}
        for i in range(2)
    ] + [
        {'type': 'commit', 'repo': 'satoLG/game', 'url': 'game/1'},
        {'type': 'readme', 'repo': 'satoLG/game', 'preview': '3D with three.js'},
        {'type': 'repository_metadata', 'repo': 'satoLG/game',
         'repository_metadata': {'primary_language': 'JavaScript', 'file_extensions': {'.js': 8}}},
        {'type': 'repository_metadata', 'repo': 'satoLG/portfolio',
         'repository_metadata': {'primary_language': 'TypeScript'}},
    ]
    monkeypatch.setattr(chat_context.rag, 'catalog', lambda **_: {'docs': docs})
    previous = [{'question': 'Me fala sobre o segundo repositório mais commitado'}]
    question = 'qual a linguagem desse repositorio ai'
    result = chat_context.collect(question, previous)['rag']
    assert result['target_repositories'] == ['satoLG/game']
    assert result['repository_metadata'] == [
        {'repo': 'satoLG/game', 'primary_language': 'JavaScript', 'file_extensions': {'.js': 8}}
    ]
    assert result['documents'][0]['type'] == 'readme'
    assert {doc['repo'] for doc in result['documents']} == {'satoLG/game'}
    explicit = chat_context.collect('E a linguagem de satoLG/portfolio?', previous)['rag']
    assert explicit['target_repositories'] == ['satoLG/portfolio']
    assert chat_context.collect('Qual a linguagem do game?')['rag']['target_repositories'] == ['satoLG/game']
    assert chat_context.collect('e a linguagem?', previous)['rag']['target_repositories'] == ['satoLG/game']
    assert chat_context.collect(question)['rag'] == {'reference_unresolved': True}


def test_profile_birth_date_only_attached_for_personal_date_questions(vm):
    directory = config.HERMES_HOME / 'private'
    directory.mkdir()
    (directory / 'owner-profile.json').write_text(json.dumps(
        {'name': 'Nome de teste', 'birth_date': '2000-01-01', 'experience': [{'role': 'Dev'}]}))
    basic = chat_context.collect('Oi')['owner_profile']
    assert basic['name'] == 'Nome de teste'
    assert 'birth_date' not in basic and 'experience' not in basic
    profile = chat_context.collect('Me fala da formação do Leonardo')['owner_profile']
    assert profile['experience'][0]['role'] == 'Dev'
    assert 'birth_date' not in profile
    assert chat_context.collect('Qual é a idade do Sato?')['owner_profile']['birth_date'] == '2000-01-01'


def test_owner_identity_and_professional_follow_ups_need_no_magic_words(vm, monkeypatch):
    directory = config.HERMES_HOME / 'private'
    directory.mkdir()
    (directory / 'owner-profile.json').write_text(json.dumps({
        'name': 'Leonardo Sato', 'bio': 'Desenvolvedor back-end desde 2017.',
        'experience': [{'organization': 'Empresa', 'role': 'Dev'}],
        'education': [{'degree': 'Engenharia de Software'}],
        'sources': {'owner': 'Informado pelo proprietário'},
        'birth_date': '1996-06-05', 'password': 'never-send-this',
    }))
    def unexpected(**_):
        raise AssertionError('Identity and career do not need the repository index')
    monkeypatch.setattr(chat_context.rag, 'catalog', unexpected)
    for question in ('quem é o dono desse site?', 'sobre o sato deveria ter, fala dele',
                     'E a experiência dele?', 'Me fala da formação do Leonardo'):
        context = chat_context.collect(question)
        profile = context['owner_profile']
        assert profile['name'] == 'Leonardo Sato'
        assert 'rag' not in context
        assert 'birth_date' not in profile and 'password' not in profile
    assert chat_context.collect('E a experiência dele?')['owner_profile']['experience'][0]['role'] == 'Dev'
    assert 'birth_date' not in chat_context.collect('Qual a idade da Terra?')['owner_profile']


def test_project_overview_includes_readmes_metadata_and_changes_without_github_keyword(vm, monkeypatch):
    docs = []
    for repo in ('satoLG/game', 'satoLG/portfolio'):
        docs += [
            {'type': 'readme', 'repo': repo, 'title': repo + ' README',
             'preview': 'Objetivo documentado de ' + repo, 'url': repo + '/README.md'},
            {'type': 'repository_metadata', 'repo': repo, 'url': repo,
             'repository_metadata': {'primary_language': 'JavaScript'}},
            {'type': 'commit', 'repo': repo, 'title': 'Melhora controles',
             'updated': '2026-11-12', 'url': repo + '/commit/1'},
        ]
    monkeypatch.setattr(chat_context.rag, 'catalog', lambda **_: {'docs': docs, 'total': len(docs)})
    for question in ('Quais trabalhos ele fez até então?', 'E seus projetos?',
                     'O que ele desenvolveu recentemente?'):
        overview = chat_context.collect(question)['rag']['project_overview']
        assert {item['repo'] for item in overview} == {'satoLG/game', 'satoLG/portfolio'}
        for item in overview:
            assert item['readme']['preview'] == 'Objetivo documentado de ' + item['repo']
            assert item['repository_metadata']['primary_language'] == 'JavaScript'
            assert item['recent_changes'][0]['url'] == item['repo'] + '/commit/1'


def test_project_follow_up_keeps_target_and_explicit_project_switch_wins(vm, monkeypatch):
    docs = [{'type': 'readme', 'repo': 'satoLG/' + name, 'preview': name}
            for name in ('game', 'portfolio')]
    monkeypatch.setattr(chat_context.rag, 'catalog', lambda **_: {'docs': docs})
    previous = [{'question': 'Fala do repositório game', 'repository': 'satoLG/game'}]
    assert chat_context.collect('Como ele funciona?', previous)['rag']['target_repositories'] == ['satoLG/game']
    assert chat_context.collect('E o portfolio?', previous)['rag']['target_repositories'] == ['satoLG/portfolio']
    switched = [{'question': 'Quem é Sato?'}] + previous
    assert chat_context.collect('Como ele funciona?', switched)['rag'] == {'reference_unresolved': True}


def test_project_overview_is_bounded_and_recent_queries_use_commit_dates(vm, monkeypatch):
    docs = [{'type': 'readme', 'repo': f'satoLG/project-{i}', 'preview': 'Documentado'} for i in range(9)]
    docs += [
        {'type': 'commit', 'repo': 'satoLG/project-0', 'title': 'Antigo',
         'updated': '2020-01-01', 'url': 'old/1'},
        {'type': 'commit', 'repo': 'satoLG/project-1', 'title': 'Novo',
         'updated': datetime.now(timezone.utc).isoformat(), 'url': 'new/1'},
    ]
    monkeypatch.setattr(chat_context.rag, 'catalog', lambda **_: {'docs': docs})
    result = chat_context.collect('Quais projetos ele fez?')['rag']
    assert len(result['project_overview']) == 6 and result['project_overview_is_partial']
    assert result['documents'] == []
    assert all(set(group) == {'repo', 'commit_count'} for group in result['commit_summary']['by_repo'])
    recent = chat_context.collect('Quais projetos nos últimos 3 meses?')['rag']['project_overview']
    assert [item['repo'] for item in recent] == ['satoLG/project-1']


def test_missing_or_invalid_profile_does_not_break_context(vm):
    assert chat_context.collect('Quem é Sato?') == {}
    directory = config.HERMES_HOME / 'private'
    directory.mkdir()
    path = directory / 'owner-profile.json'
    for content in ('not json', '[]'):
        path.write_text(content)
        assert chat_context.collect('Quem é Sato?') == {}


PATTERN_HIT = {'title': 'Strategy para os motores', 'repo': 'satoLG/x', 'type': 'pull_request',
               'preview': 'Aplica o padrão Strategy', 'url': 'https://github.com/satoLG/x/pull/1',
               'updated': '2026-11-01T00:00:00Z', 'vector': [0.1]}


def test_design_pattern_questions_search_rag_and_others_do_not(vm, monkeypatch):
    monkeypatch.setattr(chat_context.rag, 'catalog', lambda **_: {'total': 1, 'docs': [
        {'type': 'readme', 'repo': 'satoLG/x', 'title': 'README', 'url': 'https://github.com/satoLG/x'}]})
    monkeypatch.setattr(chat_context.rag, 'search', lambda q, limit=8: [PATTERN_HIT])
    for question in ('Quais design patterns o Léo usa?', 'Que padrões de projeto ele aplica?'):
        data = chat_context.collect(question)['rag']
        assert not data.get('error')
        assert data['pattern_search']['hits'][0]['url'] == PATTERN_HIT['url']
        assert 'vector' not in data['pattern_search']['hits'][0]

    def forbidden(*_, **__):
        raise AssertionError('busca só para perguntas de design patterns')
    monkeypatch.setattr(chat_context.rag, 'search', forbidden)
    assert 'rag' not in chat_context.collect('Oi, tudo bem?')
    assert not chat_context.wants_patterns('Ele usa singleton ou factory?')


def test_pattern_search_survives_catalog_failure_and_reports_missing_hits(vm, monkeypatch):
    def offline(*_, **__):
        raise RuntimeError('indice offline')
    monkeypatch.setattr(chat_context.rag, 'catalog', offline)
    monkeypatch.setattr(chat_context.rag, 'search', lambda q, limit=8: [])
    search = chat_context.collect('Quais design patterns o Léo usa?')['rag']['pattern_search']
    assert search['no_hits'] is True and search['hits'] == []

    monkeypatch.setattr(chat_context.rag, 'search', offline)
    search = chat_context.collect('Quais design patterns o Léo usa?')['rag']['pattern_search']
    assert search['error'] and search['hits'] == []


def test_bare_repository_name_loads_its_evidence(vm, monkeypatch):
    docs = [{'type': 'readme', 'repo': 'satoLG/biscoidino', 'title': 'biscoidino README',
             'preview': 'Site de biscoitos com jogo do dino', 'url': 'https://github.com/satoLG/biscoidino'},
            {'type': 'readme', 'repo': 'satoLG/portfolio', 'title': 'portfolio README', 'preview': 'Ilha 3D'}]
    monkeypatch.setattr(chat_context.rag, 'catalog', lambda **_: {'docs': docs})
    for question in ('Me conta mais do biscoidino', 'Biscoidino !!!!!'):
        data = chat_context.collect(question)['rag']
        assert data['target_repositories'] == ['satoLG/biscoidino']
        assert {doc['repo'] for doc in data['documents']} == {'satoLG/biscoidino'}
    assert 'rag' not in chat_context.collect('Oi, tudo bem?')
