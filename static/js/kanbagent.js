// kanbagent: conforto por cima dos formulários. Sem JS tudo funciona por formulário e link;
// com JS os cards se arrastam entre as listas, e só acendem as listas permitidas pelas regras.
import {press, release} from './button-sounds.js';
import {enhanceRich, richElement} from './rich-text.js';
import {needsClamp} from './clamp.js';

enhanceRich();

// Comentários longos da timeline começam numa prévia de 5 linhas (CSS .kb-clamped) com
// "Ver mais"/"Ver menos", como a home. 5 linhas (e não as 2 da pergunta da home) porque o
// comentário costuma ser texto rico de agente. Sem JS o texto aparece inteiro.
function clampLongBlocks() {
  for (const node of document.querySelectorAll('[data-clamp]')) {
    if ('clampDone' in node.dataset) continue;
    if (node.closest('details:not([open])')) continue;   // fechado não tem altura; mede ao abrir
    node.dataset.clampDone = '';
    node.classList.add('kb-clamped');
    if (!needsClamp(node.scrollHeight, node.clientHeight)) {
      node.classList.remove('kb-clamped');
      continue;
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'kb-more';
    btn.setAttribute('aria-expanded', 'false');
    btn.textContent = 'Ver mais';
    btn.addEventListener('click', () => {
      const collapsed = node.classList.toggle('kb-clamped');
      btn.textContent = collapsed ? 'Ver mais' : 'Ver menos';
      btn.setAttribute('aria-expanded', String(!collapsed));
    });
    node.after(btn);
  }
}
clampLongBlocks();
// Seções do card (Artefatos, Proposta, Atividade…) começam fechadas; ao abrir, mede as prévias.
document.addEventListener('toggle', (e) => { if (e.target.matches?.('.kb-section[open]')) clampLongBlocks(); }, true);

// Ícone do sprite Lucide como HTML (ADR 0011). Nomes fixos do código, nunca vindos do usuário.
const SPRITE = new URL('../icons/lucide.svg', import.meta.url).href;
const icon = (name) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><use href="${SPRITE}#${name}"/></svg>`;

// Tipo de pedido → selo enquanto o agente trabalha (igual ao JOB_TEXT do kanbagent_web.py).
const JOB_TEXT = {
  proposta: ['propondo…', 'O Hermes está escrevendo a proposta'],
  execucao: ['executando…', 'O Claude está executando o card'],
  revisao_codigo: ['revisando…', 'O Hermes está revisando o PR'],
};

for (const form of document.querySelectorAll('form[data-autosubmit]')) {
  form.addEventListener('change', () => form.requestSubmit());
}

// Confirmação no modal do próprio site (nunca window.confirm/alert).
const confirmDialog = document.getElementById('kb-confirm');
function askConfirm({title, message, ok = 'Confirmar', danger = false}) {
  if (!confirmDialog) return Promise.resolve(true);
  confirmDialog.querySelector('h2').textContent = title;
  confirmDialog.querySelector('[data-confirm-message]').textContent = message || '';
  const button = confirmDialog.querySelector('[data-confirm-ok]');
  button.textContent = ok;
  button.classList.toggle('danger', danger);
  return new Promise((resolve) => {
    confirmDialog.returnValue = '';
    confirmDialog.addEventListener('close', () => resolve(confirmDialog.returnValue === 'ok'), {once: true});
    confirmDialog.showModal();
    button.focus();
  });
}

for (const form of document.querySelectorAll('form[data-confirm]')) {
  form.addEventListener('submit', async (event) => {
    if (form.dataset.confirmed) return;
    event.preventDefault();
    const submitter = event.submitter;
    const yes = await askConfirm({title: form.dataset.confirmTitle || 'Confirmar?', message: form.dataset.confirm,
                                  ok: form.dataset.confirmOk, danger: 'confirmDanger' in form.dataset});
    if (!yes) return;
    form.dataset.confirmed = '1';
    form.requestSubmit(submitter);
  });
}

// Esforço x espera: enquanto o card está aberto, visível e com interação nos últimos 60 s, avisa o servidor
// a cada 15 s. Aba em segundo plano ou parada não conta como esforço.
const attention = document.querySelector('[data-attention]');
if (attention) {
  let lastTouch = Date.now();
  const touch = () => { lastTouch = Date.now(); };
  for (const type of ['pointerdown', 'pointermove', 'keydown', 'scroll', 'wheel', 'touchstart']) {
    window.addEventListener(type, touch, {passive: true});
  }
  const ping = () => {
    if (document.visibilityState !== 'visible' || Date.now() - lastTouch > 60000) return;
    fetch(attention.dataset.attention, {method: 'POST', credentials: 'same-origin', keepalive: true,
                                        headers: {'X-Chat-CSRF': attention.dataset.csrf}}).catch(() => {});
  };
  ping();
  setInterval(ping, 15000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') touch(); });
}

// Escolha de repositório: o nome do repositório novo só aparece quando "Novo repositório…" é escolhido.
for (const picker of document.querySelectorAll('[data-repo-picker]')) {
  const select = picker.querySelector('select');
  const extra = picker.querySelector('[data-new-repo]');
  const sync = () => {
    const fresh = select.value === '__novo__';
    extra.hidden = !fresh;
    extra.querySelector('input[name=novo_repo]').required = fresh;
  };
  select.addEventListener('change', sync);
  sync();
}

// --- arrastar e soltar -----------------------------------------------------------------------------

const board = document.querySelector('.kb-board[data-rules]');
if (board) setupDrag(board);

// --- Hermes escrevendo ao vivo ---------------------------------------------------------------------
// Enquanto houver card travado na tela, pergunta a cada poucos segundos em que passo o Hermes está;
// quando ele termina (ou falha), recarrega para o card aparecer na lista nova.
let watching = false;
function watchJobs() {
  if (watching || !document.querySelector('[data-watch-job]')) return;
  watching = true;
  const tick = async () => {
    const ids = [...new Set([...document.querySelectorAll('[data-watch-job]')].map((el) => el.dataset.watchJob))];
    if (!ids.length) { watching = false; return; }
    try {
      const response = await fetch(`/kanbagent/api/jobs?cards=${ids.join(',')}`, {credentials: 'same-origin'});
      if (response.ok) {
        const jobs = await response.json();
        for (const id of ids) {
          const job = jobs[id];
          if (!job || !['queued', 'running'].includes(job.status)) { location.reload(); return; }
          for (const el of document.querySelectorAll(`[data-watch-job="${id}"] [data-job-progress]`)) {
            el.textContent = job.progress || (job.status === 'queued' ? 'na fila' : 'começando');
          }
        }
      }
    } catch { /* rede caiu: tenta de novo no próximo ciclo */ }
    setTimeout(tick, document.hidden ? 10000 : 3000);
  };
  setTimeout(tick, 2000);
}
watchJobs();

function setupDrag(board) {
  const rules = JSON.parse(board.dataset.rules);
  const csrf = board.dataset.csrf;
  const dialog = document.getElementById('kb-move');
  const trash = document.querySelector('.kb-trash');
  const HOLD_MS = 320, SLOP = 6;
  let pending = null, drag = null, justDragged = false;

  const targets = () => [...document.querySelectorAll('[data-drop]')];

  board.addEventListener('pointerdown', (event) => {
    const card = event.target.closest('.kb-card[data-card]');
    if (!card || event.button > 0 || card.matches('.kb-busy,.kb-locked')) return;
    pending = {card, id: event.pointerId, x: event.clientX, y: event.clientY, touch: event.pointerType !== 'mouse', timer: 0};
    // Mouse: sem isso o navegador seleciona texto ao arrastar (o clique continua abrindo o card).
    if (!pending.touch) event.preventDefault();
    // No toque, segurar abre o arrasto; mexer antes disso é rolar a página.
    if (pending.touch) pending.timer = setTimeout(() => pending && start(pending.x, pending.y), HOLD_MS);
  });

  addEventListener('pointermove', (event) => {
    if (drag) { move(event.clientX, event.clientY); return; }
    if (!pending || event.pointerId !== pending.id) return;
    const far = Math.hypot(event.clientX - pending.x, event.clientY - pending.y) > SLOP;
    if (!far) return;
    if (pending.touch) cancelPending(); else start(event.clientX, event.clientY);
  });

  addEventListener('pointerup', (event) => {
    if (drag) finish(event.clientX, event.clientY); else cancelPending();
  });
  addEventListener('pointercancel', () => { if (drag) abort(); else cancelPending(); });
  addEventListener('keydown', (event) => { if (event.key === 'Escape' && drag) abort(); });
  // Enquanto arrasta no toque a página não rola.
  addEventListener('touchmove', (event) => { if (drag) event.preventDefault(); }, {passive: false});
  // Arrastar não abre o card.
  board.addEventListener('click', (event) => {
    if (justDragged && event.target.closest('.kb-card')) { event.preventDefault(); event.stopPropagation(); }
  }, true);
  board.addEventListener('contextmenu', (event) => { if (drag || pending?.touch) event.preventDefault(); });

  function cancelPending() {
    if (pending) clearTimeout(pending.timer);
    pending = null;
  }

  function start(x, y) {
    const {card} = pending;
    clearTimeout(pending.timer);
    pending = null;
    const rect = card.getBoundingClientRect();
    const ghost = card.cloneNode(true);
    ghost.classList.add('kb-ghost');
    ghost.removeAttribute('href');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.style.width = `${rect.width}px`;
    document.body.append(ghost);
    const allowed = new Set((card.dataset.next || '').split(' ').filter(Boolean));
    drag = {card, ghost, dx: x - rect.left, dy: y - rect.top, allowed, over: null};
    card.classList.add('kb-dragging-source');
    document.body.classList.add('kb-dragging');
    for (const zone of targets()) {
      const stage = zone.dataset.drop;
      if (stage === card.dataset.stage) continue;
      zone.classList.add(allowed.has(stage) ? 'kb-drop-ok' : 'kb-drop-no');
    }
    if (trash) trash.classList.toggle('kb-trash-on', allowed.has('descartado'));
    navigator.vibrate?.(12);
    press('hi75-knob');
    move(x, y);
  }

  function zoneAt(x, y) {
    const el = document.elementFromPoint(x, y)?.closest('[data-drop]');
    return el && el.classList.contains('kb-drop-ok') ? el : null;
  }

  function move(x, y) {
    drag.ghost.style.transform = `translate(${x - drag.dx}px, ${y - drag.dy}px) rotate(3deg)`;
    const zone = zoneAt(x, y);
    if (zone !== drag.over) {
      drag.over?.classList.remove('kb-drop-hover');
      zone?.classList.add('kb-drop-hover');
      drag.over = zone;
    }
    // Perto das bordas o quadro rola sozinho.
    const box = board.getBoundingClientRect(), edge = 48;
    if (x < box.left + edge) board.scrollLeft -= 14;
    else if (x > box.right - edge) board.scrollLeft += 14;
  }

  function cleanup() {
    drag.ghost.remove();
    drag.card.classList.remove('kb-dragging-source');
    document.body.classList.remove('kb-dragging');
    for (const zone of targets()) zone.classList.remove('kb-drop-ok', 'kb-drop-no', 'kb-drop-hover');
    trash?.classList.remove('kb-trash-on');
    justDragged = true;
    setTimeout(() => { justDragged = false; }, 50);
  }

  function abort() { cleanup(); drag = null; }

  async function finish(x, y) {
    const zone = zoneAt(x, y);
    const {card} = drag;
    cleanup();
    drag = null;
    if (!zone) return;
    const from = card.dataset.stage, to = zone.dataset.drop, key = `${from}>${to}`;
    let texto = null;
    if (to === 'descartado' || rules.returns.includes(key)) {
      texto = await ask(card, from, to, key);
      if (texto === undefined) return;
    }
    await commit(card, to, texto);
  }

  // Diálogo para movimentos que pedem comentário (ou confirmação, no descarte).
  function ask(card, from, to, key) {
    const required = rules.needsText.includes(key);
    const title = card.querySelector('.kb-card-title')?.textContent || 'Card';
    const area = dialog.querySelector('textarea');
    const error = dialog.querySelector('.kb-dialog-error');
    dialog.querySelector('h2').textContent = rules.labels[key] || (to === 'descartado' ? 'Descartar o card' : `Mover para ${rules.stages[to]}`);
    dialog.querySelector('[data-move-help]').textContent = to === 'descartado'
      ? `Descartar "${title}"? O card sai do quadro (fica em "Mostrar descartados").`
      : required ? `"${title}": diga o que mudar. O comentário fica na atividade do card.`
        : `"${title}": quer deixar um comentário? (opcional)`;
    area.hidden = to === 'descartado';
    area.required = required;
    area.value = '';
    area.placeholder = required ? 'O que mudar?' : 'Comentário (opcional)';
    error.hidden = true;
    dialog.querySelector('[data-move-ok]').textContent = to === 'descartado' ? 'Descartar' : 'Mover';
    dialog.querySelector('[data-move-ok]').classList.toggle('danger', to === 'descartado');
    return new Promise((resolve) => {
      const onClose = () => {
        dialog.removeEventListener('close', onClose);
        resolve(dialog.returnValue === 'ok' ? (area.value.trim() || null) : undefined);
      };
      const form = dialog.querySelector('form');
      form.onsubmit = (event) => {
        if (event.submitter?.value === 'ok' && required && !area.value.trim()) {
          event.preventDefault();
          error.textContent = 'Escreva o comentário para continuar.';
          error.hidden = false;
          area.focus();
        }
      };
      dialog.returnValue = '';
      dialog.addEventListener('close', onClose);
      dialog.showModal();
      if (!area.hidden) area.focus();
    });
  }

  async function commit(card, to, texto) {
    const item = card.closest('li');
    const list = document.querySelector(`.kb-list[data-drop="${to}"] .kb-cards`);
    const origin = item.parentElement, next = item.nextSibling;
    // Otimista: o card já vai para a lista nova e volta se o servidor recusar.
    card.classList.add('kb-busy');
    if (list) list.prepend(item); else item.remove();
    counts();
    try {
      const response = await fetch(`/kanbagent/api/cards/${card.dataset.card}/stage`, {
        method: 'POST', credentials: 'same-origin',
        headers: {'Content-Type': 'application/json', 'X-Chat-CSRF': csrf},
        body: JSON.stringify(texto ? {para: to, texto} : {para: to}),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || `Erro ${response.status}`);
      release('hi75-medium');
      update(card, data);
    } catch (error) {
      origin.insertBefore(item, next);
      counts();
      toast(error.message);
    } finally {
      card.classList.remove('kb-busy');
    }
  }

  function update(card, data) {
    const stage = data.etapa_atual;
    let moves = data.proximas || [];
    if (stage === 'proposta' && !(data.proposta || '').trim()) moves = moves.filter((s) => s !== 'revisao');
    card.dataset.stage = stage;
    card.dataset.next = moves.join(' ');
    card.querySelector('.kb-label[data-stage]')?.setAttribute('data-stage', stage);
    card.querySelector('.kb-label[data-stage]')?.setAttribute('title', rules.stages[stage]);
    const since = card.querySelector('.kb-badge-time [data-since]');
    if (since) since.textContent = 'agora';
    const badges = card.querySelector('.kb-badges');
    badges?.querySelector('.kb-badge-wait')?.remove();
    badges?.querySelector('.kb-badge-fail')?.remove();
    if (['queued', 'running'].includes(data.job?.status)) {
      // Pediu trabalho a um agente: card travado até ele terminar, com o passo atual ao vivo.
      const [busy, who] = JOB_TEXT[data.job.kind] || JOB_TEXT.proposta;
      card.dataset.next = '';
      card.dataset.watchJob = card.dataset.card;
      card.classList.add('kb-locked');
      badges?.insertAdjacentHTML('afterbegin', `<span class="kb-badge kb-badge-wait" title="${who}"><span class="kb-spinner" aria-hidden="true"></span> ${busy} <span data-job-progress>na fila</span></span>`);
      watchJobs();
    }
    if (data.ajustes) {
      let adj = badges?.querySelector('[data-ajustes]');
      if (!adj) { badges?.insertAdjacentHTML('beforeend', `<span class="kb-badge" title="Voltas de ajuste" data-ajustes>${icon('rotate-ccw')} <span></span></span>`); adj = badges?.lastElementChild; }
      const n = adj?.querySelector('span');
      if (n) n.textContent = data.ajustes;
    }
  }

  function counts() {
    for (const list of document.querySelectorAll('.kb-list')) {
      const count = list.querySelector('.kb-count');
      if (count) count.textContent = list.querySelectorAll('.kb-cards > li').length;
    }
  }

  function toast(message) {
    const note = document.createElement('p');
    note.className = 'notice kb-flash error kb-toast';
    note.setAttribute('role', 'alert');
    note.textContent = message;
    document.body.append(note);
    setTimeout(() => note.remove(), 5000);
  }
}


// Chat com um agente do time: envia sem recarregar e acompanha a resposta (pendente → texto). Sem JS o
// formulário envia e a página recarrega. Mensagens seguidas do mesmo autor se juntam (sem repetir nome e
// foto) e cada dia ganha um separador, como num app de chat.
const chatBox = document.querySelector('[data-chat]');
if (chatBox) {
  const scroller = chatBox.querySelector('.kb-chat-scroll');
  const log = chatBox.querySelector('.kb-chat-log');
  const form = chatBox.querySelector('.kb-composer-bar');
  const input = form.querySelector('textarea');
  const send = form.querySelector('.kb-send');
  const headers = {'Content-Type': 'application/json', 'X-Chat-CSRF': chatBox.dataset.csrf};
  const GAP = 5 * 60 * 1000;   // até 5 min do mesmo autor = mesma sequência
  let timer = null;
  const nearBottom = () => scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 120;
  const scrollDown = () => { scroller.scrollTop = scroller.scrollHeight; };
  const svgIcon = (name) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `${document.querySelector('.kb-send use')?.getAttribute('href').split('#')[0]}#${name}`);
    svg.append(use);
    return svg;
  };
  const render = (m) => {
    const li = document.createElement('li');
    li.className = `kb-msg${m.autor === 'sato' ? ' mine' : ''}${m.status !== 'done' ? ` ${m.status}` : ''}`;
    Object.assign(li.dataset, {id: m.id, status: m.status, autor: m.autor, at: m.criado_em});
    const mate = document.querySelector(`.kb-conv[href$="/time/${m.autor}"]`);
    if (mate?.style.getPropertyValue('--agent')) li.style.setProperty('--agent', mate.style.getPropertyValue('--agent'));
    const img = Object.assign(document.createElement('img'), {src: m.avatar, alt: '', width: 28, height: 28, className: 'kb-msg-pic'});
    const body = document.createElement('div');
    body.className = 'kb-msg-body';
    const meta = document.createElement('p');
    meta.className = 'kb-msg-meta';
    const who = document.createElement('strong');
    who.textContent = m.nome;
    const time = document.createElement('time');
    time.dateTime = m.criado_em;
    time.textContent = clock(m.criado_em);
    meta.append(who, ' ', time);
    const bubble = document.createElement('div');
    bubble.className = 'kb-bubble';
    if (m.status === 'done') bubble.append(richElement(m.texto));
    else if (m.status === 'failed') {
      const p = document.createElement('p');
      p.className = 'kb-msg-error';
      p.append(svgIcon('triangle-exclamation-point'), `Não respondeu: ${m.erro || 'erro'}`);
      bubble.append(p);
    } else {
      const p = document.createElement('p');
      p.className = 'kb-typing';
      p.setAttribute('aria-label', `${m.nome} está escrevendo`);
      p.append(document.createElement('span'), document.createElement('span'), document.createElement('span'));
      bubble.append(p);
    }
    body.append(meta, bubble);
    if (m.status === 'done' && m.aviso) {      // respondeu pelo motor reserva (ADR 0023)
      const note = document.createElement('p');
      note.className = 'kb-msg-note';
      note.title = m.aviso;
      note.append(svgIcon('refresh-cw'), ` pela reserva${m.motor ? ` · ${m.motor}` : ''}`);
      body.append(note);
    }
    li.append(img, body);
    return li;
  };
  // Separadores de dia e sequências do mesmo autor, recalculados a cada mudança.
  const dayKey = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toDateString(); };
  const dayLabel = (iso) => {
    const d = new Date(iso), today = new Date(), yesterday = new Date(Date.now() - 864e5);
    if (d.toDateString() === today.toDateString()) return 'Hoje';
    if (d.toDateString() === yesterday.toDateString()) return 'Ontem';
    return d.toLocaleDateString('pt-BR', {weekday: 'long', day: 'numeric', month: 'long'});
  };
  const arrange = () => {
    for (const sep of log.querySelectorAll('.kb-day')) sep.remove();
    const items = [...log.querySelectorAll('.kb-msg')];
    let prev = null;
    for (const li of items) {
      if (!prev || dayKey(prev.dataset.at) !== dayKey(li.dataset.at)) {
        const sep = document.createElement('li');
        sep.className = 'kb-day';
        sep.setAttribute('role', 'separator');
        sep.textContent = dayLabel(li.dataset.at);
        li.before(sep);
        prev = null;
      }
      const joined = prev && prev.dataset.autor === li.dataset.autor
        && new Date(li.dataset.at) - new Date(prev.dataset.at) < GAP;
      li.classList.toggle('cont', !!joined);
      prev?.classList.toggle('cont-next', !!joined);
      li.classList.remove('cont-next');
      prev = li;
    }
  };
  const upsert = (m) => {
    log.querySelector('.kb-chat-empty')?.remove();
    const old = log.querySelector(`.kb-msg[data-id="${m.id}"]`);
    const node = render(m);
    if (old) old.replaceWith(node); else log.append(node);
  };
  const pending = () => log.querySelector('[data-status="pending"], [data-status="running"]');
  const poll = async () => {
    timer = null;
    const first = pending();
    if (!first) return;
    try {
      const stick = nearBottom();
      const after = Number(first.dataset.id) - 1;
      const response = await fetch(`${chatBox.dataset.chat}?depois=${after}`, {credentials: 'same-origin'});
      if (response.ok) for (const m of await response.json()) upsert(m);
      arrange();
      if (stick) scrollDown();
    } catch { /* tenta de novo */ }
    if (pending()) timer = setTimeout(poll, 2500);
  };
  const syncSend = () => { send.disabled = !input.value.trim(); };
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const texto = input.value.trim();
    if (!texto) return;
    send.disabled = true;
    try {
      const response = await fetch(chatBox.dataset.send, {method: 'POST', credentials: 'same-origin', headers,
                                                           body: JSON.stringify({texto})});
      const data = await response.json();
      if (!response.ok) { alertBox(data.error || 'Não foi possível enviar.'); return; }
      input.value = '';
      for (const m of data) upsert(m);
      arrange();
      scrollDown();
      if (!timer) timer = setTimeout(poll, 1500);
    } catch {
      alertBox('Sem conexão. Tente de novo.');
    } finally {
      syncSend();
      input.focus();
    }
  });
  input.addEventListener('input', syncSend);
  // Enter envia; Shift+Enter quebra linha. Durante a composição de um IME (keyCode 229 cobre o Safari),
  // o Enter só confirma o caractere.
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey) return;
    event.preventDefault();
    if (event.isComposing || event.keyCode === 229) return;
    form.requestSubmit();
  });
  function alertBox(text) {
    let note = form.querySelector('.kb-chat-note');
    if (!note) {
      note = document.createElement('p');
      note.className = 'kb-chat-note';
      note.setAttribute('role', 'alert');
      form.prepend(note);
    }
    note.textContent = text;
    setTimeout(() => note.remove(), 5000);
  }
  for (const t of log.querySelectorAll('time[datetime]')) t.textContent = clock(t.dateTime);
  arrange();
  syncSend();
  scrollDown();
  if (matchMedia('(hover: hover)').matches) input.focus({preventScroll: true});
  if (pending()) timer = setTimeout(poll, 1500);
}

// Lista de conversas: busca pelo nome, papel, título do card ou projeto; horários no fuso do navegador.
const convList = document.querySelector('[data-conv-list]');
if (convList) {
  const search = document.querySelector('[data-conv-search]');
  const none = convList.querySelector('[data-conv-none]');
  const plain = (text) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const filter = () => {
    const query = plain(search.value.trim());
    let shown = 0;
    for (const link of convList.querySelectorAll('.kb-conv')) {
      const hit = !query || plain(link.dataset.convName || link.textContent).includes(query);
      link.parentElement.hidden = !hit;
      shown += hit;
    }
    for (const section of convList.querySelectorAll('.kb-conv-section')) {
      section.hidden = !section.querySelector('li:not([hidden])');
      if (query && section.tagName === 'DETAILS') section.open = true;
    }
    none.hidden = shown > 0;
  };
  // Também ao carregar: o navegador pode devolver o texto da busca ao voltar para a página.
  if (search) { search.addEventListener('input', filter); if (search.value) filter(); }
  const today = new Date().toDateString();
  for (const t of convList.querySelectorAll('time[datetime]')) {
    const d = new Date(t.dateTime);
    if (Number.isNaN(d.getTime())) continue;
    t.textContent = d.toDateString() === today ? clock(t.dateTime)
      : d.toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit'});
  }
  convList.querySelector('[aria-current="page"]')?.scrollIntoView({block: 'nearest'});
}

function clock(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'});
}

// Robôs 3D do time (página Time e chat): o three.js só carrega onde há avatar de agente.
if (document.querySelector('canvas[data-bot]')) {
  import('./team-bots.js').then(m => m.mountTeamBots()).catch(() => {});
}
