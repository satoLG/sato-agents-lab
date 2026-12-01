"""Importa uma versão nova da base de carreira, com diff e aprovação.

Sem --apply só valida e mostra o que muda: é o momento de revisar. Com --apply guarda as fontes
brutas em fontes/ (com sha256), arquiva a versão anterior em historico/ e grava a nova.

    python tools/import_knowledge.py carreira novo.json --source curriculo.pdf --source experiencia.md
    python tools/import_knowledge.py carreira novo.json --source ... --apply
    python tools/import_knowledge.py carreira novo.json --from-legacy   # diff contra o owner-profile.json antigo

Formato e fluxo: docs/base-de-conhecimento.md.
"""
import argparse
import hashlib
import json
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from hermes_dashboard import config, knowledge  # noqa: E402


def sha256(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def store_sources(files, data, directory):
    """Copia as fontes brutas e preenche `file`/`sha256` na entrada de mesmo id (prefixo do nome)."""
    directory.mkdir(parents=True, exist_ok=True)
    for file in map(Path, files):
        digest = sha256(file)
        target = directory / f"{data['updated']}-{file.name}"
        if not target.exists():
            shutil.copy2(file, target)
        entry = next((s for s in data['sources'] if s.get('file') == file.name), None)
        if entry:
            entry['file'], entry['sha256'] = f'fontes/{target.name}', digest
        else:
            print(f'aviso: {file.name} não aparece em "sources[].file"; guardado mesmo assim')


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('base', choices=['carreira'])
    parser.add_argument('file', nargs='?', help='JSON novo no formato carreira/1')
    parser.add_argument('--source', action='append', default=[], help='documento bruto que originou a versão')
    parser.add_argument('--apply', action='store_true', help='grava depois de revisar o diff')
    parser.add_argument('--from-legacy', action='store_true', help='compara com ~/.hermes/private/owner-profile.json')
    args = parser.parse_args(argv)

    target = knowledge.career_path()
    current = json.loads(target.read_text(encoding='utf-8')) if target.exists() else None

    if not args.file:
        parser.error('informe o JSON novo')
    data = json.loads(Path(args.file).read_text(encoding='utf-8'))
    errors = knowledge.validate(data)
    if errors:
        print('Inválido:\n  ' + '\n  '.join(errors))
        return 1

    if args.from_legacy:
        legacy = config.HERMES_HOME / 'private' / 'owner-profile.json'
        old = json.loads(legacy.read_text(encoding='utf-8')) if legacy.exists() else {}
        old = {key: old[key] for key in ('name', 'bio', 'skills', 'experience', 'education', 'certificates') if key in old}
        new = {key: value for key, value in knowledge.owner_profile(data).items() if key in old}
        print('Comparação com o owner-profile.json antigo (formato do chat):')
        lines = knowledge.diff(old, new)
    else:
        print(f'Comparação com {target}' + ('' if current else ' (ainda não existe)') + ':')
        lines = knowledge.diff(current, data)
    print('\n'.join(lines) if lines else '(sem mudanças)')
    print(f'\n{len(lines)} linha(s) de diferença.')

    if not args.apply:
        print('Nada gravado. Revise e rode de novo com --apply.')
        return 0
    store_sources(args.source, data, target.parent / 'fontes')
    if current:
        history = target.parent / 'historico'
        history.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
        shutil.copy2(target, history / f'carreira-{stamp}.json')
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'Gravado em {target}.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
