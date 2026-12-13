// The café's behaviour: tap a thing, place an order, rush hour, Kitchen/Cloud labels and tilt.
// Everything here is an enhancement: without it the chalkboard menu still teaches every idea.

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const data = JSON.parse($('#cafe-data').textContent);
const { concepts, courses, orderRoute, pinLabels, dishes, pins } = data;
const byId = Object.fromEntries(concepts.map((c) => [c.id, c]));
const courseTitle = Object.fromEntries(courses.map((c) => [c.id, c.title]));

const scene = $('#scene');
const pan = $('#pan');
const panel = $('#panel');
const body = $('#panel-body');
const tilt = $('#tilt');
const token = $('.token', scene);
const introHTML = body.innerHTML;
const phone = matchMedia('(max-width: 900px)');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const vb = $('.layer.pins').viewBox.baseVal;

let mode = 'intro';
let returnFocus = null;

// ───────── shared helpers ─────────
function light(id) {
  $$('.pin.on, .spot.lit', scene).forEach((el) => el.classList.remove('on', 'lit'));
  if (!id) return;
  $$(`.pin[data-spot="${id}"]`, scene).forEach((el) => el.classList.add('on'));
  $$(`.spot[data-spot="${id}"]`, scene).forEach((el) => el.classList.add('lit'));
}

function panTo(id) {
  if (!phone.matches || !pins[id]) return;
  const frac = (pins[id][0] - vb.x) / vb.width;
  const left = frac * scene.clientWidth - pan.clientWidth / 2;
  const behavior = reduce.matches ? 'auto' : 'smooth';
  pan.scrollTo({ left: Math.max(0, left), behavior });
  // keep the thing in view above the bottom sheet
  const r = scene.getBoundingClientRect();
  const y = r.top + ((pins[id][1] - vb.y) / vb.height) * r.height;
  const want = innerHeight * 0.2;
  if (y < 12 || y > innerHeight * 0.36) window.scrollBy({ top: y - want, behavior });
}

function openPanel() {
  panel.classList.add('open');
  document.body.classList.toggle('sheet-open', phone.matches);
}

function setMode(next) {
  if (mode === 'rush' && next !== 'rush') stopRush(true);
  if (mode === 'order' && next !== 'order') scene.classList.remove('ordering');
  mode = next;
}

function close() {
  setMode('intro');
  light(null);
  body.innerHTML = introHTML;
  panel.classList.remove('open', 'compact');
  document.body.classList.remove('sheet-open');
  if (returnFocus && document.contains(returnFocus)) returnFocus.focus();
  returnFocus = null;
}

// ───────── tap a thing: the concept card ─────────
function openConcept(id, opts = {}) {
  const c = byId[id];
  if (!c) return;
  setMode('concept');
  const i = concepts.indexOf(c);
  const inCourse = concepts.filter((x) => x.course === c.course);
  const n = String(inCourse.indexOf(c) + 1).padStart(2, '0');
  const prev = concepts[(i - 1 + concepts.length) % concepts.length];
  const next = concepts[(i + 1) % concepts.length];
  body.innerHTML = `
    <article class="card">
      <p class="eyebrow mono">${courseTitle[c.course]} · ${n}</p>
      <h2 id="card-title" tabindex="-1">${esc(c.kitchen)} <em aria-label="is">→</em> ${esc(c.cloud)}</h2>
      <div class="row"><span class="label">In the kitchen</span><p>${esc(c.k)}</p></div>
      <div class="row"><span class="label">In the cloud</span><p>${esc(c.c)}</p></div>
      <p class="seen"><span class="label">You’ll meet it as</span>${esc(c.seen)}</p>
      ${c.note ? `<p class="note">“${esc(c.note)}”</p>` : ''}
      <div class="cardnav">
        <button type="button" class="btn" data-open="${prev.id}" aria-label="Previous: ${esc(prev.kitchen)}"><span>← ${esc(shortName(prev))}</span></button>
        <button type="button" class="btn" data-open="${next.id}" aria-label="Next: ${esc(next.kitchen)}"><span>${esc(shortName(next))} →</span></button>
      </div>
    </article>`;
  panel.classList.remove('compact');
  openPanel();
  light(c.spot ? id : null);
  if (c.spot) panTo(id);
  if (opts.focus) $('#card-title').focus({ preventScroll: true });
}
const shortName = (c) => (pinLabels[c.id] ? pinLabels[c.id][0] : c.kitchen.replace(/^The /, '').replace(/^“|”$/g, ''));

// ───────── place an order ─────────
const order = { dish: null, step: 0, branch: 'hit' };
const route = () => orderRoute.filter((s) => !s.branch || s.branch === order.branch);

function startOrder() {
  setMode('order');
  order.dish = null;
  order.step = 0;
  order.branch = 'hit';
  light(null);
  body.innerHTML = `
    <div class="order">
      <p class="eyebrow mono">Place an order</p>
      <h2 class="step-cloud" tabindex="-1" id="order-title">What would you like?</h2>
      <p class="step-say">Pick a dish and follow its ticket through the kitchen, one step at a time. It’s the same trip a request makes through a system.</p>
      <div class="dish-pick">${dishes.map((d) => `<button type="button" class="btn" data-dish="${d.id}"><span>${esc(d.name)}</span><span aria-hidden="true">→</span></button>`).join('')}</div>
    </div>`;
  panel.classList.add('compact');
  openPanel();
  $('#order-title').focus({ preventScroll: true });
}

function renderStep(focusNext) {
  const r = route();
  const s = r[order.step];
  const d = dishes.find((x) => x.id === order.dish);
  const say = s.say.replace('{station}', d.station).replace('{hit}', d.hit).replace('{miss}', d.miss);
  const atPrep = s.spot === 'prep' || (s.branch === 'miss' && s.spot === 'pantry');
  const last = order.step === r.length - 1;
  body.innerHTML = `
    <div class="order">
      <p class="eyebrow mono">${esc(d.name)} · step ${order.step + 1} of ${r.length}</p>
      <div class="steps" aria-hidden="true">${r.map((_, i) => `<i class="${i <= order.step ? 'done' : ''}"></i>`).join('')}</div>
      <h2 class="step-cloud">${esc(s.cloud)}</h2>
      <p class="step-say">${esc(say)}</p>
      ${atPrep ? `<div class="branch" role="group" aria-label="Is it already prepped?">
        <button type="button" class="btn" data-branch="hit" aria-pressed="${order.branch === 'hit'}">Cache hit</button>
        <button type="button" class="btn" data-branch="miss" aria-pressed="${order.branch === 'miss'}">Cache miss</button></div>` : ''}
      <div class="cardnav">
        <button type="button" class="btn" data-step="-1" ${order.step === 0 ? 'disabled' : ''}>← Back</button>
        ${last ? `<button type="button" class="btn primary" data-action="order">Order again</button>` : `<button type="button" class="btn primary" data-step="1" id="next-step">Next →</button>`}
      </div>
      <p class="mono" style="margin-top:12px;color:var(--ink-3)">Tap <button type="button" class="link" data-open="${s.spot}">${esc(pinLabels[s.spot][0])}</button> to read about it.</p>
    </div>`;
  scene.classList.add('ordering');
  const [x, y] = pins[s.spot];
  token.style.transform = `translate(${x}px, ${y - 2}px)`;
  light(s.spot);
  panTo(s.spot);
  if (focusNext) ($('#next-step') || $('[data-action="order"]', body))?.focus({ preventScroll: true });
}

// ───────── rush hour ─────────
const sim = { on: false, timer: null, t: 0, queue: 3, extra: 0, carry: 0, served: 0, turned: 0, hiSince: 0, loSince: 0, breaker: 'closed', breakerAt: 0, log: [] };
const BASE_COOKS = 3;
const COOK_RATE = 0.8; // tickets a second, per cook
const RAIL = 24;

function clock() {
  const now = new Date(Date.now() + sim.t * 60000 * 0.25);
  return now.toTimeString().slice(0, 5);
}
function note(text) {
  sim.log.unshift({ at: clock(), text });
  sim.log = sim.log.slice(0, 4);
}

function startRush() {
  setMode('rush');
  Object.assign(sim, { on: true, t: 0, extra: 0, carry: 0, served: 0, turned: 0, hiSince: 0, loSince: 0, breaker: 'closed', log: [] });
  note('Rush hour. Orders start flooding in.');
  sim.queue = Math.max(sim.queue, 8);
  setRushSwitch(true);
  body.innerHTML = `
    <div class="rush">
      <p class="eyebrow mono">Rush hour</p>
      <h2 class="step-cloud" tabindex="-1" id="rush-title">Watch the rail</h2>
      <p class="step-say">Three cooks can’t keep up. When the rail stays full, the head chef calls in another cook (autoscaling). When it’s quiet, they go home.</p>
      <div class="meters">
        <div class="meter" id="m-rate"><span class="label">Orders/min</span><b>0</b></div>
        <div class="meter" id="m-queue"><span class="label">On the rail</span><b>0</b></div>
        <div class="meter" id="m-cooks"><span class="label">Cooks</span><b>3</b></div>
        <div class="meter" id="m-wait"><span class="label">Wait</span><b>0s</b></div>
      </div>
      <div class="bar-q" aria-hidden="true"><span id="m-bar"></span></div>
      <ul class="log" id="m-log"></ul>
      <div class="rush-actions">
        <button type="button" class="btn" data-action="breaker" id="breaker-btn">Trip the dosa breaker</button>
        <button type="button" class="btn ghost" data-action="rush">End rush hour</button>
      </div>
    </div>`;
  panel.classList.add('compact');
  openPanel();
  light('rail');
  panTo('rail');
  $('#rush-title').focus({ preventScroll: true });
  clearInterval(sim.timer);
  sim.timer = setInterval(tick, 250);
  tick();
}

function endRush() {
  sim.on = false;
  setRushSwitch(false);
  note('Rush is over. Orders slow down.');
}

function stopRush(silent) {
  clearInterval(sim.timer);
  sim.timer = null;
  sim.on = false;
  sim.queue = 3;
  sim.extra = 0;
  sim.breaker = 'closed';
  setRushSwitch(false);
  scene.classList.remove('scaled', 'breaker-open', 'alarming');
  scene.dataset.queue = '0';
  showTickets(3);
  if (!silent) close();
}

function setRushSwitch(on) {
  $$('[role="switch"][data-action="rush"]').forEach((b) => b.setAttribute('aria-checked', String(on)));
}

function tripBreaker() {
  if (sim.breaker !== 'closed') return;
  sim.breaker = 'open';
  sim.breakerAt = sim.t;
  note('Dosa burner keeps failing. Breaker trips: no dosa tickets for a while.');
}

function tick() {
  const dt = 0.25;
  sim.t += dt;
  const arrive = sim.on ? 3.0 : 0.25;
  sim.carry += arrive * dt * (0.7 + Math.random() * 0.6);
  let incoming = Math.floor(sim.carry);
  sim.carry -= incoming;

  // the breaker: open for 6s, then one test ticket, then closed again
  if (sim.breaker === 'open' && sim.t - sim.breakerAt > 6) {
    sim.breaker = 'half';
    note('Breaker half-open: one dosa ticket goes through as a test.');
  } else if (sim.breaker === 'half' && sim.t - sim.breakerAt > 8) {
    sim.breaker = 'closed';
    note('The test dosa came out fine. Breaker closed, dosa is back.');
  }
  if (sim.breaker === 'open') {
    for (let i = 0; i < incoming; i++) if (Math.random() < 1 / 3) { incoming--; sim.turned++; }
  }

  // rate limit: the rail only holds so many
  const room = RAIL - sim.queue;
  if (incoming > room) {
    if (sim.queue >= RAIL - 1 && Math.random() < 0.3) note('Rail full. New orders wait outside (rate limited).');
    incoming = room;
  }
  sim.queue += incoming;

  const cooks = BASE_COOKS + sim.extra - (sim.breaker === 'open' ? 1 : 0);
  const done = Math.min(sim.queue, cooks * COOK_RATE * dt);
  sim.served += done;
  sim.queue = Math.max(0, sim.queue - done);

  // autoscaling
  if (sim.queue > 8) { sim.hiSince += dt; } else sim.hiSince = 0;
  if (sim.queue < 3) { sim.loSince += dt; } else sim.loSince = 0;
  if (sim.hiSince > 1 && sim.extra < 2) {
    sim.extra++;
    sim.hiSince = 0;
    note(sim.extra === 1 ? 'Rail over 8 tickets. Head chef calls in a cook.' : 'Still backed up. A second extra cook joins.');
  }
  if (sim.loSince > 4 && sim.extra > 0) {
    sim.extra--;
    sim.loSince = 0;
    note('Quiet again. An extra cook heads home.');
  }

  const q = Math.round(sim.queue);
  scene.classList.toggle('scaled', sim.extra > 0);
  scene.classList.toggle('breaker-open', sim.breaker === 'open');
  scene.classList.toggle('alarming', q > 18);
  scene.dataset.queue = q > 20 ? '3' : q > 15 ? '2' : q > 10 ? '1' : '0';
  showTickets(q);

  const cap = (BASE_COOKS + sim.extra) * COOK_RATE;
  const set = (id, v, hot) => { const m = $(id); if (!m) return; $('b', m).textContent = v; m.classList.toggle('hot', !!hot); };
  set('#m-rate', Math.round(arrive * 60), sim.on);
  set('#m-queue', q, q > 8);
  set('#m-cooks', BASE_COOKS + sim.extra);
  set('#m-wait', `${Math.round(q / cap)}s`, q / cap > 8);
  const bar = $('#m-bar');
  if (bar) bar.style.width = `${(q / RAIL) * 100}%`;
  const log = $('#m-log');
  if (log) log.innerHTML = sim.log.map((l) => `<li><span class="mono">${l.at}</span><span>${esc(l.text)}</span></li>`).join('');
  const bb = $('#breaker-btn');
  if (bb) { bb.disabled = sim.breaker !== 'closed'; bb.textContent = sim.breaker === 'open' ? 'Breaker open…' : sim.breaker === 'half' ? 'Testing…' : 'Trip the dosa breaker'; }

  if (!sim.on && q <= 3 && sim.extra === 0 && sim.breaker === 'closed') {
    clearInterval(sim.timer);
    sim.timer = null;
    note('Back to normal: three cooks, a short rail.');
    if (log) log.innerHTML = sim.log.map((l) => `<li><span class="mono">${l.at}</span><span>${esc(l.text)}</span></li>`).join('');
  }
}

function showTickets(n) {
  $$('.ticket', scene).forEach((t) => {
    const i = Number(t.dataset.i);
    t.style.opacity = i < n ? '1' : '0';
  });
}

// ───────── Kitchen / Cloud labels ─────────
function setView(v) {
  scene.dataset.view = v;
  $$('.seg [data-view]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.view === v)));
}

// ───────── events ─────────
document.addEventListener('click', (e) => {
  const t = e.target.closest('button, [data-spot]');
  if (!t) return;
  if (t.dataset.view) return setView(t.dataset.view);
  if (t.dataset.open) return openConcept(t.dataset.open, { focus: true });
  if (t.dataset.show) {
    $('.stage').scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: 'start' });
    return openConcept(t.dataset.show);
  }
  if (t.dataset.dish) { order.dish = t.dataset.dish; order.step = 0; return renderStep(true); }
  if (t.dataset.step) { order.step = Math.max(0, Math.min(route().length - 1, order.step + Number(t.dataset.step))); return renderStep(true); }
  if (t.dataset.branch) {
    const s = route()[order.step];
    order.branch = t.dataset.branch;
    const r = route();
    order.step = Math.min(r.length - 1, r.findIndex((x) => x.spot === 'prep'));
    if (s.spot === 'pantry' && order.branch === 'hit') order.step = r.findIndex((x) => x.spot === 'prep');
    return renderStep(false);
  }
  const a = t.dataset.action;
  if (a === 'order') { returnFocus = t; return startOrder(); }
  if (a === 'rush') {
    if (mode === 'rush' && sim.on) return endRush();
    returnFocus = t;
    return startRush();
  }
  if (a === 'breaker') return tripBreaker();
  if (a === 'close') return close();
  if (a === 'tilt') return enableMotion(t);
  if (t.dataset.spot && scene.contains(t)) {
    returnFocus = t.classList.contains('pin') ? t : null;
    return openConcept(t.dataset.spot, { focus: !!returnFocus && e.detail === 0 });
  }
});

scene.addEventListener('keydown', (e) => {
  const pin = e.target.closest('.pin');
  if (!pin || (e.key !== 'Enter' && e.key !== ' ')) return;
  e.preventDefault();
  returnFocus = pin;
  openConcept(pin.dataset.spot, { focus: true });
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && (panel.classList.contains('open') || mode !== 'intro')) close();
});

// the chalkboard: a "show in the café" button for things that are drawn
$$('details[data-concept]').forEach((d) => {
  const c = byId[d.dataset.concept];
  if (!c.spot) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'link show-in';
  b.dataset.show = c.id;
  b.textContent = 'Show me in the café ↑';
  $('.dish-body', d).append(b);
});

showTickets(3);
// on phones, start the pan in the middle of the room
requestAnimationFrame(() => { if (phone.matches) pan.scrollLeft = (scene.clientWidth - pan.clientWidth) * 0.42; });

// ───────── tilt ─────────
const MAX = 4;
function setTilt(rx, ry) {
  tilt.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
  tilt.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
}
if (!reduce.matches) {
  const stage = $('.stage');
  stage.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = scene.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    setTilt(-y * MAX * 1.2, x * MAX * 1.6);
  });
  stage.addEventListener('pointerleave', () => setTilt(0, 0));

  if ('DeviceOrientationEvent' in window && matchMedia('(hover: none) and (pointer: coarse)').matches && 'ontouchstart' in window) {
    const b = $('.tilt-btn');
    b.hidden = false;
  }
}
let motionOn = false;
function enableMotion(btn) {
  const go = () => {
    if (motionOn) return;
    motionOn = true;
    btn.hidden = true;
    let base = null;
    window.addEventListener('deviceorientation', (e) => {
      if (e.beta == null) return;
      base ??= { b: e.beta, g: e.gamma };
      const clamp = (v) => Math.max(-1, Math.min(1, v));
      setTilt(-clamp((e.beta - base.b) / 20) * MAX, clamp((e.gamma - base.g) / 20) * MAX * 1.5);
    });
  };
  const D = window.DeviceOrientationEvent;
  if (D && typeof D.requestPermission === 'function') {
    D.requestPermission().then((s) => s === 'granted' && go()).catch(() => {});
  } else go();
}
