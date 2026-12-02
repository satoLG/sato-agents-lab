// Mapa vivo dos fluxos (/fluxos, ADR 0018). Um grafo JointJS por fluxo: caixas são passos,
// linhas levam o trabalho adiante. Cada evento real que chega pelo SSE manda um pacote
// correndo pela linha até o passo e acende a caixa.
import * as joint from '../vendor/joint.module.js';

const data = JSON.parse(document.getElementById('flow-data').textContent);
const names = data.nomes;
const feed = document.getElementById('flow-feed');
const status = document.getElementById('flow-status');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const seen = new Set();
const latest = new Map();          // "fluxo/passo" -> epoch do último evento
const history = [];                // eventos conhecidos, para "Rever o último"
const FEED_MAX = 30;
const COLORS = {'chat-web': '#579dff', hermes: '#9f8fef', rag: '#4bce97', ideia: '#fea362', deploy: '#e774bb', 'hermes-versao': '#e2b203'};
const INK = {body: '#22272b', line: '#a6c5e24d', title: '#dee4ea', muted: '#8c9bab', fail: '#f87168'};

const Node = joint.dia.Element.define('flow.Node', {
  size: {width: 150, height: 86},
  attrs: {
    body: {width: 'calc(w)', height: 'calc(h)', rx: 12, ry: 12, fill: INK.body, stroke: INK.line, strokeWidth: 1.5, cursor: 'pointer'},
    halo: {width: 'calc(w+12)', height: 'calc(h+12)', x: -6, y: -6, rx: 16, ry: 16, fill: 'none', stroke: 'transparent', strokeWidth: 3, pointerEvents: 'none'},
    dot: {cx: 14, cy: 14, r: 4, fill: INK.muted},
    title: {x: 'calc(0.5*w)', y: 12, textAnchor: 'middle', textVerticalAnchor: 'top', fontSize: 14, fontWeight: 600, fill: INK.title,
            textWrap: {width: -28, maxLineCount: 2, ellipsis: true}, pointerEvents: 'none'},
    tech: {x: 'calc(0.5*w)', y: 'calc(h-24)', textAnchor: 'middle', textVerticalAnchor: 'bottom', fontSize: 11.5, fill: '#8fb8ff',
           textWrap: {width: -16, maxLineCount: 2, ellipsis: true}, pointerEvents: 'none'},
    last: {x: 'calc(0.5*w)', y: 'calc(h-8)', textAnchor: 'middle', textVerticalAnchor: 'bottom', fontSize: 10, fill: INK.muted, pointerEvents: 'none'},
  },
}, {
  markup: [{tagName: 'rect', selector: 'halo'}, {tagName: 'rect', selector: 'body'}, {tagName: 'circle', selector: 'dot'},
           {tagName: 'text', selector: 'title'}, {tagName: 'text', selector: 'tech'}, {tagName: 'text', selector: 'last'}],
});

const graphs = new Map();          // fluxo -> {paper, nodes: Map(passo -> element), links: Map("a>b" -> link)}
const lastStep = new Map();        // fluxo -> {passo, t}: de onde o próximo pacote sai

// Camadas: distância desde o primeiro passo, seguindo só as arestas que avançam.
function layers(flow) {
  const ids = flow.ordem;
  const rank = new Map([[ids[0], 0]]);
  const forward = flow.arestas.filter((e) => !e[3]);
  for (let changed = true, guard = 0; changed && guard < 50; guard++) {
    changed = false;
    for (const [a, b] of forward) {
      if (rank.has(a) && !rank.has(b)) { rank.set(b, rank.get(a) + 1); changed = true; }
    }
  }
  ids.forEach((id, i) => { if (!rank.has(id)) rank.set(id, i); });
  const columns = [];
  for (const id of ids) (columns[rank.get(id)] ??= []).push(id);
  return columns.filter(Boolean);
}

function ago(seconds) {
  if (seconds < 60) return 'agora mesmo';
  if (seconds < 3600) return `há ${Math.floor(seconds / 60)} min`;
  if (seconds < 86400) return `há ${Math.floor(seconds / 3600)} h`;
  return 'sem eventos hoje';
}

function build(container) {
  const id = container.dataset.graph;
  const flow = names[id];
  const color = COLORS[id] || '#579dff';
  // Célula (coluna, linha) de cada passo: a grade do fluxo, ou camadas a partir do primeiro passo.
  const cells = new Map();
  if (flow.grade) Object.entries(flow.grade).forEach(([step, cell]) => cells.set(step, cell));
  else layers(flow).forEach((column, c) => column.forEach((step, r) => cells.set(step, [c, r])));
  // Mede pelo cartão: o contêiner vazio fica escondido (sem JS não há diagrama) e mede 0.
  const card = container.parentElement;
  const style = getComputedStyle(card);
  const width = card.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  const vertical = width < 640;
  const loops = flow.arestas.some((e) => e[3]);
  // No celular o diagrama gira: colunas viram linhas.
  const place = ([c, r]) => (vertical ? [r, c] : [c, r]);
  const cols = Math.max(...[...cells.values()].map((cell) => place(cell)[0])) + 1;
  const rows = Math.max(...[...cells.values()].map((cell) => place(cell)[1])) + 1;
  const across = Math.max(...[...cells.values()].map((cell) => place(cell)[0])) + 1;
  const gx = vertical ? 40 : across > 5 ? 38 : 54;
  const gy = vertical ? 46 : 64;
  const pad = 18;
  const side = loops ? (vertical ? 70 : 0) : 0;
  const below = loops && !vertical ? 70 : 0;
  const w = Math.max(vertical ? 96 : 116, Math.min(230, (width - pad * 2 - side - gx * (cols - 1)) / cols));
  const h = w < 140 ? 104 : 96;
  const paperW = Math.max(width, pad * 2 + side + cols * w + (cols - 1) * gx);
  const paperH = pad * 2 + below + rows * h + (rows - 1) * gy;
  const left = (paperW - side - (cols * w + (cols - 1) * gx)) / 2;
  const namespace = {...joint.shapes, flow: {Node}};
  const graph = new joint.dia.Graph({}, {cellNamespace: namespace});
  container.replaceChildren();
  const paper = new joint.dia.Paper({
    el: document.createElement('div'), model: graph, width: paperW, height: paperH, interactive: false, async: false,
    background: {color: 'transparent'}, cellViewNamespace: namespace,
    defaultConnectionPoint: {name: 'boundary', args: {offset: 4}},
  });
  container.append(paper.el);
  const nodes = new Map();
  for (const [step, cell] of cells) {
    const [c, r] = place(cell);
    const node = new Node({position: {x: left + c * (w + gx), y: pad + r * (h + gy)}, size: {width: w, height: h}, step,
      attrs: {title: {text: flow.passos[step]}, tech: {text: flow.tech[step]}, last: {text: 'sem eventos hoje'}}});
    node.addTo(graph);
    nodes.set(step, node);
  }
  const links = new Map();
  const pairs = new Set(flow.arestas.map(([a, b]) => `${a}>${b}`));
  for (const [a, b, label, back] of flow.arestas) {
    const link = new joint.shapes.standard.Link({
      source: {id: nodes.get(a).id}, target: {id: nodes.get(b).id},
      connector: {name: 'curve'}, z: -1, back,
      attrs: {line: {stroke: back ? INK.muted : color, strokeOpacity: back ? 0.55 : 0.7, strokeWidth: 2,
                     strokeDasharray: back ? '4 6' : '7 7', class: 'flow-link-line',
                     targetMarker: {type: 'path', d: 'M 9 -5 0 0 9 5 z', fill: back ? INK.muted : color, stroke: 'none'}}},
    });
    // Ida e volta entre os mesmos passos: cada uma curva para um lado.
    const sa = nodes.get(a).getBBox().center(); const sb = nodes.get(b).getBBox().center();
    if (back) {
      // Volta (ex.: revisão pede ajuste): arco por fora, embaixo no desktop, à direita no celular.
      const mid = sa.clone().lerp(sb, 0.5);
      link.vertices(vertical ? [{x: mid.x + w / 2 + 50, y: mid.y}] : [{x: mid.x, y: mid.y + h / 2 + 52}]);
    } else if (pairs.has(`${b}>${a}`)) {
      // Ida e volta entre os mesmos dois passos (laço do agente): uma curva para cada lado.
      const mid = sa.clone().lerp(sb, 0.5);
      const turn = a < b ? -1 : 1;
      const offset = 0.28 * Math.max(w, h) * turn;
      link.vertices([Math.abs(sa.x - sb.x) < 4 ? {x: mid.x + offset, y: mid.y} : {x: mid.x, y: mid.y + offset}]);
    }
    // No celular o laço fica curto demais para rótulo; a explicação está nos detalhes do passo.
    if (label && !(vertical && pairs.has(`${b}>${a}`))) link.labels([{attrs: {text: {text: label, fill: INK.muted, fontSize: 10}, rect: {fill: '#161a1dcc', rx: 4, ry: 4}}}]);
    link.addTo(graph);
    links.set(`${a}>${b}`, link);
  }
  paper.on('element:pointerclick', (view) => openStep(id, view.model.get('step')));
  graphs.set(id, {paper, nodes, links, color});
  refreshAges();
}

function openStep(flow, step) {
  const item = document.querySelector(`.flow-step[data-flow="${flow}"][data-step="${step}"]`);
  if (!item) return;
  item.closest('.flow-steps-wrap').open = true;
  item.querySelector('details').open = true;
  item.scrollIntoView({behavior: reduced.matches ? 'auto' : 'smooth', block: 'nearest'});
}

function hit(entry, node, failed) {
  const ink = failed ? INK.fail : entry.color;
  node.attr({halo: {stroke: ink}, body: {stroke: ink}, dot: {fill: ink}});
  clearTimeout(node.flowTimer);
  node.flowTimer = setTimeout(() => node.attr({halo: {stroke: 'transparent'}, body: {stroke: INK.line}}), reduced.matches ? 1200 : 1800);
}

function animate(e) {
  const entry = graphs.get(e.fluxo);
  if (!entry) return;
  const node = entry.nodes.get(e.passo);
  if (!node) return;
  const previous = lastStep.get(e.fluxo);
  lastStep.set(e.fluxo, {passo: e.passo, t: e.t});
  let link = previous && e.t - previous.t < 600 ? entry.links.get(`${previous.passo}>${e.passo}`) : null;
  if (!link) link = [...entry.links.entries()].find(([k, l]) => k.endsWith(`>${e.passo}`) && !l.get('back'))?.[1];
  const failed = e.ok === false;
  if (!link || reduced.matches) return hit(entry, node, failed);
  const ink = failed ? INK.fail : entry.color;
  const token = joint.V('circle', {r: 6, fill: ink, color: ink, class: 'flow-token'});
  link.findView(entry.paper).sendToken(token, {duration: 900}, () => hit(entry, node, failed));
}

function refreshAges() {
  const now = Date.now() / 1000;
  for (const [key, t] of latest) {
    const [flow, step] = key.split('/');
    const node = graphs.get(flow)?.nodes.get(step);
    if (node) node.attr({last: {text: `último ${ago(now - t)}`}, dot: {fill: now - t < 600 ? (COLORS[flow] || INK.muted) : INK.muted}});
    const text = document.querySelector(`.flow-step[data-flow="${flow}"][data-step="${step}"] [data-last]`);
    if (text) text.textContent = `último ${ago(now - t)}`;
  }
}

function clock(iso) {
  return new Date(iso).toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'});
}

function feedLine(e) {
  const flow = names[e.fluxo];
  const li = document.createElement('li');
  li.dataset.id = e.id;
  const time = document.createElement('time');
  time.dateTime = e.at;
  time.textContent = clock(e.at);
  const strong = document.createElement('strong');
  strong.textContent = flow ? flow.titulo : e.fluxo;
  strong.style.color = COLORS[e.fluxo] || '';
  const muted = document.createElement('span');
  muted.className = 'muted';
  muted.textContent = e.rotulo;
  li.append(time, ' ', strong, ` · ${flow?.passos[e.passo] ?? e.passo} `, muted);
  if (e.ok === false) li.classList.add('is-failed');
  return li;
}

// A sequência mais recente de um fluxo: eventos seguidos com menos de 10 min entre eles.
function lastRun(flow) {
  const events = history.filter((e) => e.fluxo === flow).sort((a, b) => a.t - b.t);
  const run = [];
  for (let i = events.length - 1; i >= 0 && run.length < 12; i--) {
    if (run.length && run[0].t - events[i].t > 600) break;
    run.unshift(events[i]);
  }
  return run;
}

function replay(flow) {
  lastStep.delete(flow);
  lastRun(flow).forEach((e, i) => setTimeout(() => animate(e), i * 750));
}

function take(events, live) {
  const fresh = events.filter((e) => !seen.has(e.id)).sort((a, b) => a.t - b.t);
  for (const e of fresh) {
    seen.add(e.id);
    history.push(e);
    if ((latest.get(`${e.fluxo}/${e.passo}`) ?? 0) < e.t) latest.set(`${e.fluxo}/${e.passo}`, e.t);
  }
  for (const button of document.querySelectorAll('[data-replay]')) button.hidden = !history.some((e) => e.fluxo === button.dataset.replay);
  if (live && fresh.length) {
    feed.querySelector('[data-empty]')?.remove();
    fresh.forEach((e, i) => {
      setTimeout(() => animate(e), i * 400);
      feed.prepend(feedLine(e));
    });
    while (feed.children.length > FEED_MAX) feed.lastElementChild.remove();
  }
  refreshAges();
}

for (const time of feed.querySelectorAll('time')) time.textContent = clock(time.dateTime);
for (const container of document.querySelectorAll('[data-graph]')) build(container);
take(data.eventos, false);
setInterval(refreshAges, 15000);

// Na primeira vez que um fluxo aparece na tela, ele reencena a última sequência real.
const shown = new Set();
const watcher = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    const id = entry.target.dataset.graph;
    if (entry.isIntersecting && !shown.has(id)) { shown.add(id); replay(id); }
  }
}, {threshold: 0.6});
document.querySelectorAll('[data-graph]').forEach((el) => watcher.observe(el));
document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-replay]');
  if (button) replay(button.dataset.replay);
});

let resizeTimer;
let lastWidth = innerWidth;
addEventListener('resize', () => {
  if (innerWidth === lastWidth) return;
  lastWidth = innerWidth;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => document.querySelectorAll('[data-graph]').forEach(build), 200);
});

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
