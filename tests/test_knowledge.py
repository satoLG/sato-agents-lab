import json

from hermes_dashboard import chat_context, config, knowledge, sato_agent
from tools import import_knowledge


def career(**changes):
    data = {
        'schema': 'carreira/1', 'updated': '2026-01-02',
        'sources': [{'id': 'cv', 'file': 'cv.pdf', 'description': 'Currículo de teste'}],
        'person': {'name': 'Pessoa Teste', 'location': 'Cidade/UF',
                   'links': {'github': 'https://github.com/exemplo'},
                   'private': {'birth_date': '2000-01-01', 'phone': '0000-0000', 'email': 'a@b.c'}},
        'bio': 'Sou desenvolvedora de teste.',
        'caveats': ['Não invente métricas.'],
        'experience': [{
            'organization': 'Empresa', 'start': '2020-01', 'end': None, 'sources': ['cv'],
            'roles': [{'title': 'Dev II', 'start': '2022-01', 'end': None,
                       'caveats': ['Mudança horizontal, não promoção.'],
                       'fronts': [{'name': 'Portal', 'authorship': {'leo': ['Back-end'], 'others': ['Motor']},
                                   'sources': ['cv']}]},
                      {'title': 'Dev I', 'start': '2020-01', 'end': '2022-01'}],
        }],
        'education': [{'institution': 'Escola', 'degree': 'Tecnologia', 'sources': ['cv']}],
        'certificates': [{'issuer': 'Curso', 'title': 'Certificado'}],
    }
    data.update(changes)
    return data


def install(data):
    path = knowledge.career_path()
    path.parent.mkdir(parents=True)
    path.write_text(json.dumps(data), encoding='utf-8')


def test_valid_career_has_no_errors():
    assert knowledge.validate(career()) == []


def test_validation_catches_unknown_source_missing_authorship_and_bad_dates():
    data = career()
    front = data['experience'][0]['roles'][0]['fronts'][0]
    front['sources'] = ['inexistente']
    del front['authorship']
    data['experience'][0]['start'] = 'jan/2020'
    errors = '\n'.join(knowledge.validate(data))
    assert 'inexistente' in errors and 'authorship.leo' in errors and 'AAAA' in errors
    assert knowledge.validate({'schema': 'outro'}) == ["schema deve ser 'carreira/1'"]


def test_profile_projection_keeps_caveats_with_each_role_and_never_contact(vm):
    profile = knowledge.owner_profile(career())
    roles = {item['role']: item for item in profile['experience']}
    assert roles['Dev II']['ressalvas'] == ['Mudança horizontal, não promoção.']
    assert roles['Dev II']['frentes'][0]['autoria'] == {'feito_pelo_leo': 'Back-end',
                                                         'feito_por_outras_pessoas': 'Motor'}
    assert profile['birth_date'] == '2000-01-01'
    assert '0000-0000' not in json.dumps(profile) and 'a@b.c' not in json.dumps(profile)


def test_diff_masks_private_values_and_names_list_items():
    old = career()
    new = career(certificates=[{'issuer': 'Curso', 'title': 'Certificado'}, {'issuer': 'Outro', 'title': 'Novo'}])
    new['person']['private']['phone'] = '1111-1111'
    lines = knowledge.diff(old, new)
    assert '~ person.private.phone: (privado) -> (privado)' not in lines  # máscara igual não aparece
    assert '+ certificates[Novo].issuer: Outro' in lines
    assert not any('1111' in line for line in lines)


def test_chat_prefers_career_base_over_legacy_profile(vm):
    legacy = config.HERMES_HOME / 'private'
    legacy.mkdir()
    (legacy / 'owner-profile.json').write_text(json.dumps({'name': 'Antigo'}))
    assert chat_context.collect(None, 'Oi')['owner_profile']['name'] == 'Antigo'
    install(career())
    basic = chat_context.collect(None, 'Oi')['owner_profile']
    assert basic['name'] == 'Pessoa Teste' and 'experience' not in basic
    detail = chat_context.collect(None, 'Me fala da experiência do Leonardo')['owner_profile']
    assert detail['experience'][0]['ressalvas'] and detail['ressalvas'] == ['Não invente métricas.']


def test_invalid_base_falls_back_to_legacy(vm):
    legacy = config.HERMES_HOME / 'private'
    legacy.mkdir()
    (legacy / 'owner-profile.json').write_text(json.dumps({'name': 'Antigo'}))
    install(career(updated='ontem'))
    assert chat_context.collect(None, 'Oi')['owner_profile']['name'] == 'Antigo'


def test_public_agent_gets_career_without_private_fields(vm):
    install(career())
    facts = sato_agent.context('Qual a experiência do Leonardo?')
    text = json.dumps(facts, ensure_ascii=False)
    assert 'Mudança horizontal' in text
    assert not any(value in text for value in ('2000-01-01', '0000-0000', 'a@b.c'))


def test_importer_dry_run_writes_nothing_and_apply_archives_previous(vm, tmp_path, capsys):
    new = tmp_path / 'novo.json'
    cv = tmp_path / 'cv.pdf'
    cv.write_bytes(b'%PDF teste')
    new.write_text(json.dumps(career()), encoding='utf-8')
    assert import_knowledge.main(['carreira', str(new)]) == 0
    assert not knowledge.career_path().exists()
    assert import_knowledge.main(['carreira', str(new), '--source', str(cv), '--apply']) == 0
    saved = json.loads(knowledge.career_path().read_text(encoding='utf-8'))
    assert saved['sources'][0]['file'] == 'fontes/2026-01-02-cv.pdf' and len(saved['sources'][0]['sha256']) == 64
    new.write_text(json.dumps(career(bio='Outra bio.')), encoding='utf-8')
    assert import_knowledge.main(['carreira', str(new), '--apply']) == 0
    assert len(list((knowledge.career_path().parent / 'historico').iterdir())) == 1
    assert '~ bio: Sou desenvolvedora de teste. -> Outra bio.' in capsys.readouterr().out


def test_importer_rejects_invalid_file(vm, tmp_path):
    new = tmp_path / 'novo.json'
    new.write_text(json.dumps(career(person={})), encoding='utf-8')
    assert import_knowledge.main(['carreira', str(new), '--apply']) == 1
    assert not knowledge.career_path().exists()


def test_career_names_attach_details_without_generic_career_words(vm):
    install(career())
    assert 'experience' in chat_context.collect(None, 'O que ele fez no Portal?')['owner_profile']
    assert 'experience' in chat_context.collect(None, 'Ele foi promovido?')['owner_profile']
    assert 'experience' not in chat_context.collect(None, 'Qual a capital da França?')['owner_profile']
    install_short = career()
    install_short['experience'][0]['organization'] = 'TEx'
    knowledge.career_path().write_text(json.dumps(install_short), encoding='utf-8')
    assert 'experience' in chat_context.collect(None, 'Ele definiu a arquitetura da TEx?')['owner_profile']
    assert 'experience' not in chat_context.collect(None, 'Que dia é hoje?')['owner_profile']


def test_front_authorship_reaches_both_chats_as_text_not_null(vm):
    # Regressão: o scrub cortava por profundidade e a autoria chegava como null.
    install(career())
    question = 'O que ele fez no Portal?'
    private = chat_context.collect(None, question)['owner_profile']['experience'][0]['frentes'][0]
    public = sato_agent.context(question)['owner_profile']['experience'][0]['frentes'][0]
    for front in (private, public):
        assert front['autoria'] == {'feito_pelo_leo': 'Back-end', 'feito_por_outras_pessoas': 'Motor'}
        assert None not in front.values() and None not in front['autoria'].values()
