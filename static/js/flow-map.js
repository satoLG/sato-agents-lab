// Mapa vivo dos fluxos (/fluxos): acende o passo de cada evento real que chega pelo SSE.
const data = JSON.parse(document.getElementById('flow-data').textContent);
const names = data.nomes;
const feed = document.getElementById('flow-feed');
const status = document.getElementById('flow-status');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const seen = new Set();
const latest = new Map();   // "fluxo/passo" -> epoch do último evento
const FEED_MAX = 30;

const key = (e) => `${e.fluxo}/${e.passo}`;
const step = (e) => document.querySelector(`.flow-step[data-flow="${e.fluxo}"][data-step="${e.passo}"]`);

function ago(seconds) {
  if (seconds < 60) return 'agora mesmo';
  if (seconds < 3600) return `há ${Math.floor(seconds / 60)} min`;
  return `há ${Math.floor(seconds / 3600)} h`;
}

function clock(iso) {
  return new Date(iso).toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'});
}

function refreshAges() {
  const now = Date.now() / 1000;
  for (const [id, t] of latest) {
    const [flow, name] = id.split('/');
    const node = document.querySelector(`.flow-step[data-flow="${flow}"][data-step="${name}"] [data-last]`);
    if (node) node.textContent = `último ${ago(now - t)}`;
  }
  for (const time of document.querySelectorAll('[data-when]')) {
    if (time.closest('.flow-feed')) time.textContent = clock(time.dateTime);
  }
}

function pulse(e) {
  const node = step(e);
  if (!node) return;
  node.classList.remove('is-live');
  // Reinicia a animação mesmo quando dois eventos seguidos caem no mesmo passo.
  void node.offsetWidth;
  node.classList.add('is-live');
  if (e.ok === false) node.classList.add('is-failed');
  setTimeout(() => node.classList.remove('is-live', 'is-failed'), reduced.matches ? 1500 : 2400);
}

function feedLine(e) {
  const flow = names[e.fluxo];
  const li = document.createElement('li');
  li.dataset.id = e.id;
  const time = document.createElement('time');
  time.dateTime = e.at;
  time.dataset.when = '';
  time.textContent = clock(e.at);
  const strong = document.createElement('strong');
  strong.textContent = flow ? flow.titulo : e.fluxo;
  const muted = document.createElement('span');
  muted.className = 'muted';
  muted.textContent = e.rotulo;
  li.append(time, ' ', strong, ` · ${flow?.passos[e.passo] ?? e.passo} `, muted);
  if (e.ok === false) li.classList.add('is-failed');
  return li;
}

function take(events, live) {
  // Mais antigo primeiro, para o feed e as animações seguirem a ordem em que aconteceu.
  const fresh = events.filter((e) => !seen.has(e.id)).sort((a, b) => a.t - b.t);
  for (const e of events) {
    seen.add(e.id);
    if ((latest.get(key(e)) ?? 0) < e.t) latest.set(key(e), e.t);
  }
  if (!live || !fresh.length) return refreshAges();
  feed.querySelector('[data-empty]')?.remove();
  fresh.forEach((e, index) => {
    setTimeout(() => pulse(e), index * 350);
    feed.prepend(feedLine(e));
  });
  while (feed.children.length > FEED_MAX) feed.lastElementChild.remove();
  refreshAges();
}

take(data.eventos, false);
setInterval(refreshAges, 15000);

const source = new EventSource('/api/fluxos/stream');
source.addEventListener('telemetry', (message) => {
  const payload = JSON.parse(message.data);
  if (!Array.isArray(payload.eventos)) return;
  take(payload.eventos, true);
  status.textContent = `Ao vivo · ${payload.eventos.length} eventos nas últimas 24 h.`;
  status.classList.add('is-on');
});
source.addEventListener('error', () => {
  status.textContent = 'Reconectando ao vivo…';
  status.classList.remove('is-on');
});
