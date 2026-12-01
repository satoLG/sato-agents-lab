#!/usr/bin/env bash
# Installed at ~/.hermes/scripts/update-dashboard.sh for Hermes's no-agent cron.
set -Eeuo pipefail

repo=${DASHBOARD_REPO:-/home/leona/projects/hermes-dashboard}
source_url=${DASHBOARD_SOURCE_URL:-https://github.com/satoLG/sato-agents-lab.git}
service=${DASHBOARD_SERVICE:-hermes-dashboard.service}
lock=${DASHBOARD_UPDATE_LOCK:-/home/leona/.hermes/cron/update-dashboard.lock}

die() { printf 'Dashboard update failed: %s\n' "$*" >&2; exit 1; }
mkdir -p "$(dirname "$lock")"
exec 9>"$lock"
flock -n 9 || exit 0

cd "$repo" || die "repository not found: $repo"
branch=$(git branch --show-current)
[[ $branch == main ]] || die "deployment checkout is on ${branch:-detached HEAD}, not main; preserve feature work in a separate worktree before restoring main"
[[ -z $(git status --porcelain --untracked-files=no) ]] || die 'tracked files have local changes'
old=$(git rev-parse HEAD)

# Fetch the repository directly; this operation needs Git, not the GitHub API
# or an inference provider. Refresh origin/main too: fetching only FETCH_HEAD
# leaves Git status reporting already-deployed commits as unpushed local work.
# Short outages are retried without touching the site.
fetched=false
for attempt in 1 2 3; do
  if timeout 90 git fetch --no-tags "$source_url" +refs/heads/main:refs/remotes/origin/main; then
    fetched=true
    break
  fi
  [[ $attempt == 3 ]] || sleep $((attempt * 3))
done
[[ $fetched == true ]] || die 'could not fetch main after three attempts'
new=$(git rev-parse refs/remotes/origin/main)
[[ $new != "$old" ]] || exit 0
git merge-base --is-ancestor "$old" "$new" || die "deployed main has $(git rev-list --count "$new..$old") commits absent from freshly fetched remote main; preserve them on a branch and review before updating"

# Check the candidate in isolation, while the running checkout stays intact.
candidate=$(mktemp -d /tmp/hermes-dashboard-update.XXXXXXXX)
trap 'rm -rf -- "$candidate"' EXIT
git archive "$new" | tar -x -C "$candidate" || die 'could not stage candidate'
python="$repo/venv/bin/python"
[[ -x $python ]] || die 'dashboard virtual environment is missing'
(cd "$candidate" && "$python" -m compileall -q app.py hermes_dashboard && "$python" tools/check_html.py >/dev/null && "$python" -c 'from app import app; assert app.test_client().get("/").status_code == 200') || die 'candidate validation failed'

git merge --ff-only "$new" || die 'fast-forward failed'
export XDG_RUNTIME_DIR=${XDG_RUNTIME_DIR:-/run/user/$(id -u)}
export DBUS_SESSION_BUS_ADDRESS=${DBUS_SESSION_BUS_ADDRESS:-unix:path=$XDG_RUNTIME_DIR/bus}
if ! systemctl --user restart "$service"; then
  git reset --hard "$old" >/dev/null
  systemctl --user restart "$service" || true
  die 'service restart failed; restored previous revision'
fi

healthy=false
for attempt in $(seq 1 20); do
  if curl --fail --silent --show-error --max-time 3 http://127.0.0.1:8080/ -o /dev/null 2>/dev/null &&
     curl --fail --silent --show-error --max-time 3 http://127.0.0.1:8080/dashboard -o /dev/null 2>/dev/null; then
    healthy=true
    break
  fi
  sleep 2
done
if [[ $healthy != true ]]; then
  git reset --hard "$old" >/dev/null
  systemctl --user restart "$service" || true
  die 'health check failed; restored previous revision'
fi
printf 'Dashboard updated: %s -> %s; / and /dashboard healthy.\n' "${old:0:8}" "${new:0:8}"

# Evals do Sato Agent, persona e carreira (docs/evals-persona.md): quando o deploy mexe no comportamento do
# chat, roda em segundo plano e grava em ~/.hermes/persona-evals.sqlite3 (página
# /kanbagent/evals). Nunca bloqueia nem desfaz o deploy.
if git diff --name-only "$old" "$new" -- hermes_dashboard/personas hermes_dashboard/sato_agent.py \
     hermes_dashboard/chat_context.py hermes_dashboard/knowledge.py \
     tools/web_chat_runner.py tools/eval_persona.py | grep -q .; then
  hermes_python=${HERMES_PYTHON:-$HOME/.hermes/hermes-agent/venv/bin/python}
  # Prioridade mínima: quase todo o tempo é espera de rede pelo modelo; CPU, disco
  # e memória ficam limitados para nunca disputar com o chat ou o Hermes.
  if systemd-run --user --collect --unit "persona-eval-${new:0:8}" --working-directory "$repo"        -p Nice=19 -p IOSchedulingClass=idle -p CPUWeight=10 -p MemoryMax=800M \
       /usr/bin/bash -c "timeout 3600 '$hermes_python' tools/eval_persona.py --suite todas --trigger deploy --note 'deploy ${old:0:8} -> ${new:0:8}' >> \"\$HOME/.hermes/logs/persona-eval.log\" 2>&1" \
       >/dev/null 2>&1; then
    printf 'Persona eval started in background (persona-eval-%s).\n' "${new:0:8}"
  else
    printf 'Persona eval could not start; deploy kept.\n' >&2
  fi
fi
