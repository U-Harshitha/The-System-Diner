// Service: four things you can watch happen in the café.
//   Place an order — one ticket's trip through the kitchen, stop by stop (a request, end to end)
//   Rush hour      — orders pile up on the rail until the head chef calls in cooks (autoscaling)
//   The bouncer    — who gets in and who is turned away, by rules you can switch off (firewall, rate limiting)
//   The breaker    — a burner fails, the breaker trips and the waiter offers idli instead (circuit breaker)
import * as THREE from 'three';
import { person, rbox } from './world.js';
import { C } from './palette.js';
import { dishes, orderRoute } from '../data/concepts.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };

// Update the panel in place, so buttons under a finger or a mouse are never swapped out mid-click.
function patch(el, html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  sync(el, t.content);
}
function sync(a, b) {
  const an = [...a.childNodes], bn = [...b.childNodes];
  bn.forEach((n, i) => {
    const o = an[i];
    if (!o) return a.append(n);
    if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName) return a.replaceChild(n, o);
    if (n.nodeType === 3) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; return; }
    if (n.nodeType !== 1) return;
    for (const { name } of [...o.attributes]) if (!n.hasAttribute(name)) o.removeAttribute(name);
    for (const { name, value } of [...n.attributes]) if (o.getAttribute(name) !== value) o.setAttribute(name, value);
    if (o.tagName === 'INPUT') o.checked = n.hasAttribute('checked');
    sync(o, n);
  });
  for (let i = an.length - 1; i >= bn.length; i--) an[i].remove();
}

export function startService(cafe) {
  const { scene, D, layer, reduce } = cafe;
  const panel = $('#sim');
  const modes = [...document.querySelectorAll('button[data-mode]')];
  let mode = 'explore';
  let run = 0; // bumps on every mode change, so old timers and walks stop quietly

  // ───────── people who come and go
  const actors = new Set();
  const legs = (o, t, on) => {
    if (o.children.length < 2) return;
    const a = on ? Math.sin(t * 10) * 0.55 : 0;
    o.children[0].rotation.x += (a - o.children[0].rotation.x) * 0.3;
    o.children[1].rotation.x += (-a - o.children[1].rotation.x) * 0.3;
  };
  function walk(obj, path, speed = 1.7) {
    const my = run;
    for (const a of actors) if (a.obj === obj) { actors.delete(a); a.res(false); } // a new path replaces the old one
    return new Promise((res) => actors.add({ obj, path: path.map(([x, z]) => V(x, 0, z)), speed, res, my }));
  }
  // things that fly across the kitchen: tickets to cooks, plates to tables
  const tweens = new Set();
  function fly(obj, a, b, ms) {
    const my = run;
    obj.position.copy(a);
    return new Promise((res) => tweens.add({ obj, a: a.clone(), b: b.clone(), t: 0, dur: (reduce ? 120 : ms) / 1000, res, my }));
  }
  const extras = new Set(); // meshes a simulation added, removed when it ends
  function add(obj) { scene.add(obj); extras.add(obj); return obj; }
  // people the simulations bring in can be tapped too
  function tapAs(obj, id) { obj.userData.concept = id; D.clickables.push(obj); return obj; }
  function clearExtras() {
    for (const o of extras) { scene.remove(o); const i = D.clickables.indexOf(o); if (i >= 0) D.clickables.splice(i, 1); }
    extras.clear();
    actors.clear();
    tweens.clear();
    for (const b of bubbles) b.el.remove();
    bubbles.clear();
    clearStory();
  }
  const wait = (ms) => { const my = run; return new Promise((res) => setTimeout(() => res(my === run), reduce ? Math.min(ms, 300) : ms)); };

  // little speech tags that float over a person
  const bubbles = new Set();
  function bubble(obj, text, kind = '', ms = 1800) {
    const el = document.createElement('div');
    el.className = `bubble ${kind}`;
    el.textContent = text;
    layer.append(el);
    const b = { el, obj, until: performance.now() + ms };
    bubbles.add(b);
    return b;
  }

  // ───────── telling the story: a caption by the action, a glowing ring on the floor, live counters in the scene
  const cap = document.createElement('div');
  cap.className = 'story';
  cap.hidden = true;
  cap.setAttribute('aria-live', 'polite');
  cafe.stage.append(cap);
  function story(kicker, title, text = '', kind = '') {
    const key = kicker + title;
    if (cap.dataset.key !== key) {
      cap.dataset.key = key;
      cap.className = `story ${kind}`;
      cap.innerHTML = `<span class="story-k">${esc(kicker)}</span><b class="story-t">${esc(title)}</b>${text ? `<p class="story-p">${esc(text)}</p>` : ''}`;
      cap.classList.remove('fresh'); void cap.offsetWidth; cap.classList.add('fresh');
    }
    cap.hidden = false;
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 48), new THREE.MeshBasicMaterial({ color: C.honey, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  scene.add(ring);
  const ringAt = { obj: null, x: 0, z: 0, r: 1 };
  // light up the floor under what the story is about; obj makes the ring follow someone
  function spot(x, z, r = 1, obj = null) { Object.assign(ringAt, { x, z, r, obj }); ring.visible = true; }
  // move the camera, unless the visitor has just turned or zoomed it themselves
  function shot(p, zoom, el) {
    if (performance.now() - cafe.userMovedAt < 6000) return;
    cafe.aim(p, { zoom, el });
  }
  const badges = new Map();
  // a counter that floats over a place in the café; pos is a function so it can follow someone
  function badge(key, pos, html, kind = '') {
    let b = badges.get(key);
    if (!b) {
      const el = document.createElement('div');
      layer.append(el);
      b = { el, html: null, kind: null };
      badges.set(key, b);
    }
    b.pos = pos;
    if (b.html !== html) { b.el.innerHTML = html; b.html = html; }
    if (b.kind !== kind) { b.el.className = `badge ${kind}`; b.kind = kind; }
    b.el.hidden = false;
  }
  function unbadge(key) { const b = badges.get(key); if (b) { b.el.remove(); badges.delete(key); } }
  function clearStory() {
    cap.hidden = true; cap.dataset.key = '';
    ring.visible = false;
    for (const k of [...badges.keys()]) unbadge(k);
  }

  // ───────── switching between modes
  function setMode(m) {
    if (!cafe.introDone && m !== 'explore') return;
    run++;
    mode = m;
    autoplay = true;
    modes.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
    cafe.closeCard();
    cafe.mark(null);
    clearExtras();
    rushTick = null;
    panel.onclick = panel.onchange = null;
    resetKitchen();
    cafe.stage.dataset.mode = m;
    panel.hidden = m === 'explore';
    cafe.shift(m === 'explore' || cafe.isPhone() ? 0 : 190, m !== 'explore' && cafe.isPhone() ? 46 : 0);
    if (m === 'explore') { cafe.home(); panel.innerHTML = ''; return; }
    ({ order: orderMode, rush: rushMode, firewall: doorMode, breaker: breakerMode })[m]();
    // on a phone the panel sits under a shorter café: bring both into view
    if (cafe.isPhone()) $('.modes').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }
  document.addEventListener('click', (e) => {
    const m = e.target.closest('button[data-mode]');
    if (m) setMode(m.dataset.mode);
  });

  // what every mode puts back
  const cooksHome = [];
  function resetKitchen() {
    D.tickets.forEach((t, i) => (t.visible = i < 3));
    D.extraCook.visible = false;
    D.breakerLever.rotation.z = 0;
    dosaGlow.color.set(C.honey);
    dosaGlow.emissive.set('#000000');
    for (const c of cooksHome) c.visible = false;
    smoke.forEach((s) => (s.visible = false));
    broken = false;
  }

  // ───────── autoplay, shared by the panels
  let autoplay = true;
  const autoRow = () => `<div class="auto"><span class="auto-bar ${autoplay ? '' : 'paused'}" aria-hidden="true"><i></i></span><button type="button" class="auto-btn" data-auto="1" aria-label="${autoplay ? 'Pause' : 'Play'}">${autoplay ? '❚❚ Pause' : '▶ Play'}</button></div>`;
  function autoBar(ms) {
    const i = panel.querySelector('.auto-bar i');
    if (!i) return;
    i.style.animation = 'none';
    void i.offsetWidth;
    i.style.animation = autoplay && ms ? `auto-fill ${ms}ms linear forwards` : 'none';
  }

  // ───────── 1. Place an order
  const ticket = new THREE.Group();
  const slip = rbox(0.62, 0.82, 0.03, C.paper, { r: 0.008 });
  slip.add(at(rbox(0.44, 0.06, 0.04, C.burgundy, { r: 0.005 }), 0, 0.24, 0));
  slip.add(at(rbox(0.44, 0.035, 0.04, C.navySoft, { r: 0.005 }), 0, 0.06, 0));
  slip.add(at(rbox(0.3, 0.035, 0.04, C.navySoft, { r: 0.005 }), -0.07, -0.08, 0));
  const plate = new THREE.Group();
  plate.add(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.26, 0.06, 28), new THREE.MeshStandardMaterial({ color: C.paper, roughness: 0.5 })));
  const food = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.08, 24), new THREE.MeshStandardMaterial({ color: C.honey, roughness: 0.7 }));
  food.position.y = 0.06;
  plate.add(food);
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 40), new THREE.MeshBasicMaterial({ color: C.honey, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
  halo.rotation.x = -Math.PI / 2;
  ticket.add(slip, plate, halo);
  const hop = { from: V(), to: V(), t: 1 };

  const stationX = { dosa: 3.85, coffee: 9.85, brownie: 12.85 };
  const foodColour = { dosa: C.honey, coffee: '#7a4a2c', brownie: '#4a2a22' };
  function spotPos(step, i, route, dish) {
    const x = stationX[dish.id];
    if (i === route.length - 1) return V(7.2, 1.35, 10.4); // your table
    switch (step.spot) {
      case 'sign': return V(0.5, 3.4, 11.3);
      case 'door': return V(0.5, 1.5, 11.3);
      case 'stations': return V(x, 1.75, 1.3);
      case 'prep': return V(x, 1.55, 3.55);
      case 'pantry': return V(1.1, 1.9, 2.4);
      case 'waiter': return V(D.waiter.position.x, 1.6, D.waiter.position.z);
      default: { const a = D.anchors[step.spot]; return V(a.x, Math.min(a.y - 0.6, 1.8), a.z); }
    }
  }

  function orderMode() {
    let dish = null, branch = null, i = 0, no = 400 + Math.floor(Math.random() * 500);
    const my = run;
    let timer = 0, served = 0;
    // it plays on its own: a dish is picked, the ticket moves on every few seconds, then the next order starts
    function later(ms, fn) {
      clearTimeout(timer);
      autoBar(ms);
      if (!autoplay) return;
      timer = setTimeout(() => { if (my === run && autoplay) fn(); }, ms);
    }
    function plan() {
      if (!dish) return later(3200, () => pick(dishes[served % dishes.length].id));
      const r = route();
      if (r[i].spot === 'prep' && branch === null) return later(6000, () => { branch = served % 2 ? 'hit' : 'miss'; go(i); });
      if (i === r.length - 1) return later(7500, again);
      later(6500, () => go(i + 1));
    }
    function pick(id) { dish = dishes.find((x) => x.id === id); food.material.color.set(foodColour[dish.id]); go(0); }
    function again() { served++; dish = null; branch = null; i = 0; no++; ticket.visible = false; trail.visible = false; ring.visible = false; cafe.mark(null); story('Place an order', 'A new customer is choosing…', 'Watch one order travel from the street to a table. Each stop is a part of a real system.'); shot(V(8, 0.6, 7), 0.9); render(); }
    add(ticket);
    ticket.visible = false;
    cafe.aim(V(8, 0.6, 7), { zoom: 0.9 });
    story('Place an order', 'A customer is choosing…', 'Watch one order travel from the street to a table. Each stop is a part of a real system.');
    // a dotted trail on the floor shows the way the ticket has come
    const trail = add(new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: C.burgundy, dashSize: 0.22, gapSize: 0.16, transparent: true, opacity: 0.85 })));
    function drawTrail(r) {
      const pts = r.slice(0, i + 1).map((st, k) => { const q = spotPos(st, k, r, dish); return V(q.x, 0.06, q.z); });
      trail.geometry.dispose();
      trail.geometry = new THREE.BufferGeometry().setFromPoints(pts.length > 1 ? pts : [pts[0], pts[0]]);
      trail.computeLineDistances();
      trail.visible = pts.length > 1;
    }

    const route = () => orderRoute.filter((s) => !s.branch || s.branch === branch || (branch === null && s.branch === 'hit'));
    function fill(text) { return text.replace('{station}', dish.station).replace('{hit}', dish.hit).replace('{miss}', dish.miss); }
    function go(n) {
      const r = route();
      i = clamp(n, 0, r.length - 1);
      const s = r[i];
      const p = spotPos(s, i, r, dish);
      hop.from.copy(ticket.visible ? ticket.position : V(-3, 2, 11.3));
      hop.to.copy(p);
      hop.t = reduce ? 1 : 0;
      ticket.visible = true;
      const served = s.cloud.startsWith('Response');
      slip.visible = !served;
      plate.visible = served;
      cafe.mark(s.spot);
      shot(V(p.x, 0.6, p.z), cafe.isPhone() ? 0.62 : 0.55);
      spot(p.x, p.z, 0.8);
      drawTrail(r);
      const [kname] = cafe.label(s.spot);
      const fork = s.spot === 'prep' && branch === null;
      story(`${dish.name} · stop ${i + 1} of ${r.length}`, fork ? 'The prep counter is a cache: is it ready?' : `${kname} = ${s.cloud}`,
        fork ? 'If it’s already prepped, that’s a cache hit: fast. If not, the cook goes to the pantry: a cache miss, slower.' : fill(s.say), branch === 'miss' && s.spot === 'pantry' ? 'warn' : '');
      render();
    }
    function render() {
      if (!dish) {
        patch(panel, `
          <p class="sim-kicker">Place an order · A request, end to end</p>
          ${autoRow()}
          <h2 class="sim-title">What would you like?</h2>
          <p class="sim-text">Pick a dish and follow its ticket from the street to your table. Every stop is a part of a real system.</p>
          <div class="dish-pick">${dishes.map((d) => `<button type="button" data-dish="${d.id}"><b>${esc(d.name)}</b><span>${esc(d.station)}</span></button>`).join('')}</div>`);
        return plan();
      }
      const r = route();
      const s = r[i];
      const atFork = s.spot === 'prep' && branch === null;
      const last = i === r.length - 1;
      patch(panel, `
        <p class="sim-kicker">Ticket No. ${no} · ${esc(dish.name)}</p>
        ${autoRow()}
        <div class="sim-dots" aria-hidden="true">${r.map((_, k) => `<i class="${k < i ? 'done' : k === i ? 'now' : ''}"></i>`).join('')}</div>
        <p class="sim-step">Stop ${i + 1} of ${r.length} · ${esc(cafe.label(s.spot)[0])}</p>
        <h2 class="sim-title">${esc(atFork ? 'Is it already prepped?' : s.cloud)}</h2>
        <p class="sim-text">${esc(atFork ? 'The cook checks the prep counter before going to the pantry. That counter is a cache.' : fill(s.say))}</p>
        ${atFork
          ? `<div class="sim-row"><button type="button" class="sim-btn" data-branch="hit">Yes · cache hit</button><button type="button" class="sim-btn" data-branch="miss">No · cache miss</button></div>`
          : `<div class="sim-row">
              <button type="button" class="sim-btn ghost" data-step="back" ${i === 0 ? 'disabled' : ''}>Back</button>
              ${last ? `<button type="button" class="sim-btn" data-step="again">Order again</button>` : `<button type="button" class="sim-btn" data-step="next">Next stop</button>`}
            </div>`}
        <button type="button" class="sim-link" data-read="${s.spot}">Read about ${esc(cafe.label(s.spot)[0].toLowerCase())}</button>`);
      plan();
    }
    panel.onclick = (e) => {
      const b = e.target.closest('button'); const d = { ...b?.dataset };
      if (!b) return;
      if (d.auto) { autoplay = !autoplay; render(); return; }
      if (d.dish) pick(d.dish);
      if (d.branch) { branch = d.branch; go(i); }
      if (d.step === 'next') go(i + 1);
      if (d.step === 'back') { if (i - 1 <= route().findIndex((x) => x.spot === 'prep')) branch = null; go(i - 1); }
      if (d.step === 'again') again();
      if (d.read) cafe.openCard(d.read, true);
    };
    render();
  }

  // ───────── 2. Rush hour
  // a second extra cook, for when one is not enough
  const extra2 = person({ body: C.paper, skin: C.skin[0], hair: C.navyDeep, apron: C.honey, hat: C.paper });
  extra2.visible = false;
  scene.add(extra2);
  cooksHome.push(extra2);
  const COOK_TIME = 3.2; // seconds a cook takes for one ticket
  const stationOf = (x) => ['dosa station', 'grill', 'coffee bar', 'dessert counter'][clamp(Math.round((x - 3.85) / 3), 0, 3)];
  // places customers can stand at a table, and the line outside when they're all taken
  const tablePlaces = [];
  for (const [tx, tz] of [[7.2, 10.4], [11.6, 11.8], [15, 9.4]]) {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + 0.4;
      const x = tx + Math.cos(a) * 1.55, z = tz + Math.sin(a) * 1.55;
      if (x > 0.8 && x < 17.3 && z > 7.2 && z < 13.4) tablePlaces.push({ x, z, tx, tz, who: null });
    }
  }
  const lineSpots = Array.from({ length: 7 }, (_, k) => [-0.8, 9.7 - k * 0.72]);

  function rushMode() {
    const my = run;
    const fresh = () => ({ wentHome: 0, t: 0, cooks: 3, coolDown: 0, idle: 0, phase: 'ready', log: '', served: 0, rest: 0, spawn: 0, assign: 0, orders: 0 });
    let st = fresh();
    let started = false;
    const rail = []; // tickets waiting, oldest first
    const line = []; // people waiting outside
    const team = () => [...D.cooks, ...[D.extraCook, extra2].filter((c) => c.visible && c.userData.ready)];
    const extraSpots = [[5.4, 2.35], [11.4, 2.35]];
    cafe.aim(V(7.5, 0.6, 7.6), { zoom: cafe.isPhone() ? 0.82 : 1.08, el: 50 });
    tablePlaces.forEach((p) => (p.who = null));
    D.cooks.forEach((c) => (c.userData.cooking = false));

    function arrivalGap(t) {
      if (t < 6) return 2.6; // a normal lunch
      if (t < 50) return 0.85; // the rush
      return 3.4;
    }
    function newCustomer() {
      if (line.length >= lineSpots.length) return; // the line is too long, so they go elsewhere
      const k = (st.served + line.length + rail.length) % 5;
      const p = tapAs(add(person({ body: [C.rose, C.honey, C.leaf, C.navySoft, C.burgundy][k], skin: C.skin[(k * 3) % 5], hair: C.navyDeep })), 'customer');
      p.position.set(-5.4, 0, 13.8);
      line.push(p);
      walk(p, [[-2.4, 12.4], lineSpots[line.length - 1]], 2.4).then((ok) => { if (ok) p.rotation.y = Math.PI; });
      // they order as they arrive at the door: the ticket goes on the rail
      setTimeout(() => {
        if (my !== run || !p.parent) return;
        bubble(p, ['One dosa, please', 'A coffee, please', 'Brownie, please'][st.orders++ % 3], '', 1300);
        rail.push({ who: p });
      }, reduce ? 100 : 2200);
    }
    // the first person in line takes a free place, sits down and orders
    function seatFromLine() {
      const place = tablePlaces.find((x) => !x.who);
      if (!place || !line.length) return;
      const p = line.shift();
      place.who = p;
      line.forEach((q, k) => walk(q, [lineSpots[k]], 2.0));
      walk(p, [[-1.2, 11.3], [0.8, 11.3], [2.4, 10.9], [5.6, 11.9], [place.x, place.z]], 2.4).then((ok) => {
        if (!ok || my !== run) return;
        p.rotation.y = Math.atan2(place.tx - place.x, place.tz - place.z);
        p.userData.seated = true;
      });
    }
    // served: eat at the table, or take it away if still waiting outside
    function leave(p) {
      const place = tablePlaces.find((x) => x.who === p);
      const gone = () => { if (my === run) { scene.remove(p); extras.delete(p); } };
      if (!place) {
        const k = line.indexOf(p);
        if (k >= 0) { line.splice(k, 1); line.forEach((q, j) => walk(q, [lineSpots[j]], 2.0)); }
        bubble(p, 'Takeaway, thanks!', 'ok', 1200);
        walk(p, [[-2.4, 12.4], [-5.4, 13.8]], 2.4).then(gone);
        return;
      }
      setTimeout(() => {
        if (my !== run) return;
        place.who = null;
        walk(p, [[5.6, 11.9], [2.4, 10.9], [0.8, 11.3], [-1.2, 11.3], [-5.4, 13.8]], 2.4).then(gone);
      }, reduce ? 200 : 3000);
    }
    // the head chef takes the oldest ticket off the rail and hands it to a cook who's free
    function distribute() {
      const cook = team().find((c) => !c.userData.cooking && ![...actors].some((a) => a.obj === c));
      if (!cook || !rail.length) return false;
      const tk = rail.shift();
      cook.userData.cooking = true;
      head.point = 1.2;
      head.obj.rotation.y = Math.atan2(cook.position.x - head.obj.position.x, cook.position.z - head.obj.position.z);
      bubble(head.obj, `Ticket → ${stationOf(cook.position.x)}`, '', 1100);
      const slipM = add(rbox(0.32, 0.42, 0.02, C.paper, { r: 0.006 }));
      fly(slipM, V(head.obj.position.x - 0.6, 2.0, 5.6), V(cook.position.x, 1.6, cook.position.z + 0.3), 700).then(() => {
        scene.remove(slipM); extras.delete(slipM);
        setTimeout(() => {
          if (my !== run) return;
          cook.userData.cooking = false;
          const plateM = add(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.06, 20), new THREE.MeshStandardMaterial({ color: C.paper })));
          plateM.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.07, 18), new THREE.MeshStandardMaterial({ color: C.honey })), 0, 0.05, 0));
          const who = tk.who;
          fly(plateM, V(cook.position.x, 1.3, cook.position.z + 0.4), V(cook.position.x, 1.3, 5.85), 600)
            .then(() => fly(plateM, V(cook.position.x, 1.3, 5.85), V(who.position.x, 1.25, who.position.z), 1100))
            .then(() => {
              scene.remove(plateM); extras.delete(plateM);
              if (my !== run) return;
              st.served++;
              if (who.userData.seated) bubble(who, 'Thank you!', 'ok', 1200);
              leave(who);
            });
        }, (reduce ? 0.3 : COOK_TIME * (0.85 + Math.random() * 0.3)) * 1000);
      });
      return true;
    }

    // the story, one chapter at a time: each has its own shot, and waits for the café to get there
    const P = cafe.isPhone();
    const shots = {
      door: [V(0.2, 0.6, 10.4), P ? 0.5 : 0.4, 42, null],
      rail: [V(9.4, 1.4, 5.2), P ? 0.56 : 0.44, 50, null],
      kitchen: [V(9.6, 0.6, 3.4), P ? 0.66 : 0.54, 54, [13.2, 4.7, 0.7]],
      back: [V(14.2, 0.6, 3.4), P ? 0.5 : 0.4, 48, null],
      wide: [V(7.5, 0.6, 7.6), P ? 0.82 : 1.08, 50, null],
    };
    const chapters = [
      { id: 'arrive', at: 'door', hold: 7, mark: 'door', title: 'Customers walk in and order', text: 'Each order turns into a ticket. On a website, every click or page load is a request just like this.' },
      { id: 'rail', at: 'rail', hold: 7, mark: 'rail', title: 'Tickets wait on the rail', text: 'The rail is a queue: tickets wait here in order, oldest first, until a cook is free.' },
      { id: 'chef', at: 'kitchen', hold: 7, mark: 'chef', title: 'The head chef hands out tickets', text: 'He gives the oldest ticket to whichever cook is free. Each cook is like a server doing the work.' },
      { id: 'pile', at: 'rail', hold: 5, mark: 'rail', when: () => rail.length >= 6, title: 'Tickets are piling up', text: 'Orders now come in faster than three cooks can cook them. The queue grows, and so does the wait.' },
      { id: 'scale', at: 'back', hold: 7, mark: 'rush', when: () => st.cooks >= 4, follow: () => D.extraCook, title: 'Over 8 waiting: call in a cook', text: 'A new cook walks in and starts cooking. This is autoscaling: when it gets busy, another server starts up.' },
      { id: 'scale2', at: 'back', hold: 6, mark: 'rush', when: () => st.cooks >= 5, follow: () => extra2, title: 'Still busy: one more cook', text: 'Help is added one step at a time, with a short wait to see if it was enough.' },
      { id: 'drain', at: 'rail', hold: 7, mark: 'rail', when: () => st.cooks >= 4 && rail.length <= 4, title: 'The queue goes down', text: 'With more cooks, tickets leave the rail faster than they arrive. Nobody waits long now.' },
      { id: 'down', at: 'back', hold: 7, mark: 'rush', when: () => st.wentHome > 0, title: 'Quiet again: a cook goes home', text: 'When it’s quiet, extra servers are switched off, so you only pay for what you need. That’s scaling down.' },
      { id: 'recap', at: 'wide', hold: 99, mark: null, when: () => st.phase === 'done', title: 'That’s autoscaling', text: 'Busy: add cooks. Quiet: send them home. The café always has about the right number.' },
    ];
    let ch = 0, held = 0;
    function showChapter() {
      const c = chapters[ch];
      const [p, zoom, el, r] = shots[c.at];
      shot(p, zoom, el);
      if (c.follow) spot(0, 0, 0.75, c.follow()); else if (r) spot(r[0], r[1], r[2]); else ring.visible = false;
      cafe.mark(c.mark);
      story(`Rush hour · ${ch + 1} of ${chapters.length}`, c.title, c.text);
      render();
    }
    function nextChapter(dt) {
      held += dt;
      if (held < chapters[ch].hold) return;
      const k = chapters.findIndex((c, i) => i > ch && (!c.when || c.when()));
      if (k < 0) return;
      ch = k; held = 0;
      showChapter();
    }
    const pileAt = chapters.findIndex((c) => c.id === 'pile');
    const canScale = () => ch > pileAt || (ch === pileAt && held > 2.5);

    function render() {
      const waitS = Math.round((rail.length * COOK_TIME) / st.cooks);
      patch(panel, `
        <p class="sim-kicker">Rush hour · Autoscaling</p>
        ${autoRow()}
        <ol class="chapters">${chapters.map((c, i) => `<li class="${i < ch ? 'done' : i === ch ? 'now' : ''}">${esc(c.title)}</li>`).join('')}</ol>
        <div class="stats">
          <div class="${rail.length > 8 ? 'bad' : ''}"><b>${rail.length}</b><span>tickets waiting</span></div>
          <div class="${line.length > 2 ? 'bad' : ''}"><b>${line.length}</b><span>in line outside</span></div>
          <div><b>${st.cooks}</b><span>cooks</span></div>
        </div>
        <div class="rail-meter" aria-hidden="true">${Array.from({ length: 24 }, (_, k) => `<i class="${k < rail.length ? (k >= 8 ? 'hot' : 'on') : ''}"></i>`).join('')}</div>
        <p class="meter-key"><span>Call a cook at 8</span></p>
        <p class="sim-note">Food takes about ${waitS < 1 ? 'no' : waitS} second${waitS === 1 ? '' : 's'} of waiting · ${st.served} served</p>
        <div class="sim-row">
          <button type="button" class="sim-btn ghost" data-rush="go">Start again</button>
          <button type="button" class="sim-link" data-read="rush">Read about autoscaling</button>
        </div>`);
    }
    showChapter();
    setTimeout(() => { if (my === run && !started && autoplay) runRush(); }, reduce ? 300 : 1500);
    panel.onclick = (e) => {
      const b = e.target.closest('button'); const d = { ...b?.dataset };
      if (d.auto) { autoplay = !autoplay; if (autoplay && !started) runRush(); render(); return; }
      if (d.rush) setMode('rush');
      if (d.read) cafe.openCard(d.read, true);
    };
    function runRush() { started = true; st.phase = 'ready'; render(); }
    // counters over the rail, the line outside and the kitchen
    const railBadge = () => badge('rail', () => V(11.2, 2.95, 5.6), `<b>${rail.length}</b> ticket${rail.length === 1 ? '' : 's'} waiting`, rail.length > 8 ? 'hot' : '');
    const lineBadge = () => (line.length ? badge('line', () => V(-0.8, 2.3, 8.2), `<b>${line.length}</b> in line`, line.length > 2 ? 'hot' : '') : unbadge('line'));
    const cookBadge = () => badge('cooks', () => V(16.2, 3.1, 1.4), `<b>${st.cooks}</b> cooks`, st.cooks > 3 ? 'up' : '');

    let tick = 0;
    rushTick = (dt) => {
      if (my !== run || !started || !autoplay) return;
      st.t += dt;
      nextChapter(dt);
      st.spawn -= dt;
      if (st.spawn <= 0) { newCustomer(); st.spawn = arrivalGap(st.t) * (0.7 + Math.random() * 0.6); }
      seatFromLine();
      st.assign -= dt;
      if (st.assign <= 0 && distribute()) st.assign = 0.6;
      if (st.phase === 'ready' && st.t > 6) { st.phase = 'rush'; st.log = 'Lunch! People arrive faster than three cooks can feed them. Tickets pile up on the rail, the tables fill, and a line forms outside.'; }
      // autoscaling: more than 8 tickets waiting, and the last new cook has had time to help
      st.coolDown -= dt;
      if (rail.length > 8 && st.coolDown <= 0 && st.cooks < 5 && canScale()) {
        const c = [D.extraCook, extra2][st.cooks - 3];
        const [x, z] = extraSpots[st.cooks - 3];
        c.visible = true;
        c.userData.ready = false;
        c.userData.cooking = false;
        c.position.set(17.2, 0, 2.7);
        bubble(head.obj, 'We need another cook!', 'no', 1600);
        head.point = 1.6;
        walk(c, [[15.4, 2.7], [x, z]], 2.4).then(() => { c.rotation.y = Math.PI; c.userData.ready = true; });
        st.cooks++;
        st.coolDown = 9;
        st.phase = 'scale';
        st.log = st.cooks === 4
          ? 'More than 8 tickets are waiting, so the head chef calls in another cook. In the cloud this is autoscaling: when it gets busy, another server starts up.'
          : 'Still too many tickets. Another cook comes in. Help is added a step at a time, with a pause to see if it was enough.';
      }
      if (st.phase === 'scale' && st.coolDown < 5 && rail.length < 6) { st.phase = 'drain'; st.log = 'With more cooks, tickets leave the rail faster than they arrive. The line outside gets shorter.'; }
      if (st.t > 50 && !['calm', 'done'].includes(st.phase)) { st.phase = 'calm'; st.log = 'The lunch crowd thins out.'; }
      if (st.t > 50 && !rail.length && !line.length) {
        st.idle += dt;
        if (st.idle > 3 && st.cooks > 3) {
          st.idle = 0;
          st.cooks--;
          const c = [D.extraCook, extra2][st.cooks - 3];
          c.userData.ready = false;
          bubble(head.obj, 'Thanks, you can go home', 'ok', 1500);
          st.wentHome++;
          walk(c, [[15.4, 2.7], [17.2, 2.7]], 2.4).then(() => (c.visible = false));
          st.phase = st.cooks === 3 ? 'done' : 'calm';
          st.log = st.cooks === 3 ? 'The extra cooks go home. Fewer servers when it’s quiet means a smaller bill. That’s scaling back down.' : 'Quieter now, so one extra cook goes home.';
        }
      }
      if (st.phase === 'done' && !tablePlaces.some((p) => p.who)) { st.rest += dt; if (st.rest > 6) return setMode('rush'); }
      D.tickets.forEach((tk, k) => (tk.visible = k < rail.length));
      tick += dt;
      if (tick > 0.3) { tick = 0; render(); railBadge(); lineBadge(); cookBadge(); }
    };
  }
  let rushTick = null;

  // ───────── 3. The bouncer (firewall and rate limiting)
  function doorMode() {
    const my = run;
    const rules = { banned: true, group: true };
    const tally = { in: 0, out: 0, trouble: 0 };
    const log = [];
    const P = cafe.isPhone();
    const wideShot = () => shot(V(0.6, 0.6, 10.6), P ? 0.56 : 0.46, 40);
    const closeShot = () => shot(V(1.3, 0.6, 10.2), P ? 0.42 : 0.34, 36);
    cafe.aim(V(0.6, 0.6, 10.6), { zoom: P ? 0.56 : 0.46, el: 40 });
    const bouncer = scene.children.find((o) => o.userData.concept === 'bouncer');
    spot(1.2, 9.4, 0.8);
    cafe.mark('bouncer');
    let userRules = false; // once you touch a rule, autoplay stops changing them
    const ruleText = () => !rules.banned && !rules.group ? 'Both rules are off.' : !rules.banned ? 'The banned-list rule is off.' : !rules.group ? 'The group rule is off.' : 'Both rules are on.';
    story('The bouncer · Firewall and rate limiting', 'The bouncer checks everyone at the door', 'Rule 1: no one on the banned list (a firewall). Rule 2: no more than 2 from one group at a time (rate limiting).');

    function render() {
      patch(panel, `
        <p class="sim-kicker">The bouncer · Firewall and rate limiting</p>
        ${autoRow()}
        <h2 class="sim-title">Who gets in?</h2>
        <p class="sim-text">The bouncer checks everyone at the door against two rules. Switch a rule off and see who slips through.</p>
        <label class="rule"><input type="checkbox" data-rule="banned" ${rules.banned ? 'checked' : ''}><span><b>Turn away anyone on the banned list</b><em>Firewall: keep known troublemakers out</em></span></label>
        <label class="rule"><input type="checkbox" data-rule="group" ${rules.group ? 'checked' : ''}><span><b>No more than 2 from one group at a time</b><em>Rate limiting: nobody gets to hog the place</em></span></label>
        <div class="stats">
          <div><b>${tally.in}</b><span>let in</span></div>
          <div><b>${tally.out}</b><span>turned away</span></div>
          <div class="${tally.trouble ? 'bad' : ''}"><b>${tally.trouble}</b><span>trouble inside</span></div>
        </div>
        <ol class="door-log">${log.slice(-4).reverse().map((l) => `<li class="${l.kind}">${esc(l.text)}</li>`).join('')}</ol>
        <button type="button" class="sim-link" data-read="bouncer">Read about firewalls</button>`);
    }
    render();
    panel.onclick = (e) => { const b = e.target.closest('button'); const d = { ...b?.dataset }; if (d.auto) { autoplay = !autoplay; render(); } if (d.read) cafe.openCard(d.read, true); };
    panel.onchange = (e) => { const r = e.target.dataset.rule; if (r) { userRules = true; rules[r] = e.target.checked; render(); } };

    const kinds = [
      { kind: 'guest', body: C.rose }, { kind: 'guest', body: C.honey }, { kind: 'banned' },
      { kind: 'guest', body: C.leaf }, { kind: 'group' }, { kind: 'guest', body: C.navySoft }, { kind: 'banned' }, { kind: 'guest', body: C.rose },
    ];
    let group = 0, groupNo = 0;
    async function arrive(k, n) {
      const look = k.kind === 'banned' ? { body: C.navyDeep, hair: C.burgundy } : k.kind === 'group' ? { body: '#8f8a84', hair: '#6d6863' } : { body: k.body, hair: C.navyDeep };
      const p = tapAs(add(person({ ...look, skin: C.skin[n % 5] })), k.kind === 'guest' ? 'customer' : 'bouncer');
      p.position.set(-5.4, 0, 13.6);
      const who = k.kind === 'banned' ? 'On the banned list' : k.kind === 'group' ? `Group · ${groupNo + 1} of 4` : 'Customer';
      const myNo = groupNo; if (k.kind === 'group') groupNo++;
      const key = `p${n}`;
      badge(key, () => V(p.position.x, 2.75, p.position.z), esc(who), k.kind === 'banned' ? 'hot' : k.kind === 'group' ? 'grp' : '');
      if (!(await walk(p, [[-1.2, 11.3], [0.7, 11.3], [1.9, 10.5]], 1.9).then(() => my === run))) return;
      closeShot();
      if (bouncer) bouncer.rotation.y = Math.atan2(p.position.x - 1.2, p.position.z - 9.4);
      p.rotation.y = Math.atan2(1.2 - p.position.x, 9.4 - p.position.z);
      if (!(await wait(900))) return;
      let ok = true, why = '';
      if (k.kind === 'banned' && rules.banned) { ok = false; why = 'on the banned list'; }
      if (k.kind === 'group') { group++; if (rules.group && group > 2) { ok = false; why = 'third from the same group'; } }
      const kick = `The bouncer · ${ruleText()}`;
      if (!ok && k.kind === 'banned') story(kick, 'Turned away: on the banned list', 'A firewall blocks visitors it already knows are bad, before they get inside.', 'no');
      else if (!ok) story(kick, 'Turned away: too many from one group', 'Two from this group are already in. Rate limiting stops one visitor from sending too many requests at once.', 'no');
      else if (k.kind === 'banned') story(kick, 'Trouble got in', 'The banned-list rule is off, so a known troublemaker walked straight in. That’s a website with no firewall.', 'bad');
      else if (k.kind === 'group' && group > 2) story(kick, 'The group floods in', 'With no limit, one group takes every table and other customers can’t get in. That’s why sites limit requests.', 'bad');
      else if (k.kind === 'group') story(kick, `Group guest ${group}: let in`, `Up to 2 from one group is fine.`, 'ok');
      else story(kick, 'Let in', 'Not on the banned list, not part of a crowd. In they go.', 'ok');
      if (ok) {
        const trouble = k.kind === 'banned' || (k.kind === 'group' && group > 2);
        if (trouble) { tally.trouble++; log.push({ kind: 'bad', text: k.kind === 'banned' ? 'Someone on the banned list got in' : 'A group flooded the tables' }); }
        else log.push({ kind: 'ok', text: k.kind === 'group' ? `Group guest ${group} let in` : 'Customer let in' });
        tally.in++;
        bubble(p, trouble ? 'Trouble' : 'Welcome', trouble ? 'bad' : 'ok');
        render();
        await walk(p, [[3.2, 10.7], [5.4, 12.4], [6.6, 12.9]], 1.9);
      } else {
        tally.out++;
        log.push({ kind: 'no', text: `Turned away: ${why}` });
        bubble(p, 'Not tonight', 'no');
        render();
        await walk(p, [[0.7, 11.3], [-1.2, 11.3], [-5.4, 13.6]], 2.1);
      }
      unbadge(key);
      if (my === run) { scene.remove(p); extras.delete(p); }
    }
    (async () => {
      for (let n = 0; my === run; n++) {
        while (!autoplay) if (!(await wait(400))) return;
        const k = kinds[n % kinds.length];
        // autoplay tries each rule switched off in turn, so you see what slips through
        if (n % kinds.length === 0 && !userRules) {
          const round = Math.floor(n / kinds.length) % 3;
          rules.banned = round !== 1;
          rules.group = round !== 2;
          render();
          story('The bouncer', round === 0 ? 'Both rules on' : round === 1 ? 'Now: banned-list rule off' : 'Now: group rule off',
            round === 0 ? 'Watch who the bouncer turns away, and why.' : round === 1 ? 'What happens with no firewall? Watch the next person on the banned list.' : 'What happens with no rate limit? Watch the next big group.', round ? 'warn' : '');
          wideShot();
          if (!(await wait(3200))) return;
        }
        if (k.kind === 'group') {
          group = 0; groupNo = 0;
          story(`The bouncer · ${ruleText()}`, 'A group of 4 arrives together', rules.group ? 'The rule says no more than 2 from one group at a time. Watch the third.' : 'The group rule is off. Watch them all walk in.', 'warn');
          wideShot();
          for (let g = 0; g < 4; g++) { arrive(k, n + g); if (!(await wait(1000))) return; }
          if (!(await wait(5200))) return;
        } else {
          arrive(k, n);
          if (!(await wait(5400))) return;
        }
      }
    })();
  }

  // ───────── 4. The breaker (circuit breaker and graceful degradation)
  const honeyHex = new THREE.Color(C.honey).getHexString();
  const batter = D.dosa.children.find((m) => m.material?.color?.getHexString() === honeyHex);
  const dosaGlow = batter ? (batter.material = batter.material.clone()) : new THREE.MeshStandardMaterial();
  const smoke = [];
  for (let k = 0; k < 6; k++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), new THREE.MeshStandardMaterial({ color: '#8d8580', transparent: true, opacity: 0.6, roughness: 1 }));
    s.visible = false;
    scene.add(s);
    smoke.push(s);
  }
  let broken = false;
  function breakerMode() {
    const my = run;
    const st = { state: 'closed', fails: 0, served: 0, idli: 0, log: 'Dosa orders go to the dosa station as normal.' };
    const P = cafe.isPhone();
    const K = 'The breaker · Circuit breaker';
    const shots = {
      mid: () => shot(V(5.4, 0.6, 3.6), P ? 0.66 : 0.56, 44),
      burner: () => shot(V(3.85, 0.6, 1.9), P ? 0.48 : 0.4, 40),
      box: () => shot(V(2.4, 1.2, 1.5), P ? 0.44 : 0.36, 34),
      waiter: () => shot(V(D.waiter.position.x, 0.6, D.waiter.position.z), P ? 0.52 : 0.44, 42),
    };
    cafe.aim(V(5.4, 0.6, 3.6), { zoom: P ? 0.66 : 0.56, el: 44 });
    spot(3.85, 1.5, 0.9);
    cafe.mark('breaker');
    story(K, 'Dosa orders go to the dosa station', 'Each order flies from the pass to the station and comes back as a dosa. The breaker box on the wall watches how it goes.');
    const stateName = { closed: 'Closed', open: 'Open', half: 'Half-open' };
    function counters() {
      badge('box', () => V(1.95, 3.05, 0.3), `Breaker: <b>${stateName[st.state]}</b>`, st.state === 'open' ? 'hot' : st.state === 'half' ? 'grp' : 'up');
      badge('burner', () => V(3.85, 3.5, 1.0), broken ? `Burner <b>broken</b> · ${'✕'.repeat(st.fails)}${'○'.repeat(Math.max(0, 3 - st.fails))}` : 'Burner <b>OK</b>', broken ? 'hot' : '');
    }
    function render() {
      counters();
      patch(panel, `
        <p class="sim-kicker">The breaker · Circuit breaker</p>
        ${autoRow()}
        <h2 class="sim-title">${esc({ closed: 'Closed: orders flow', open: 'Open: stop sending dosa orders', half: 'Half-open: try one order' }[st.state])}</h2>
        <p class="sim-text">${esc(st.log)}</p>
        <div class="states" aria-label="Breaker state">${['closed', 'open', 'half'].map((s) => `<span class="${st.state === s ? 'now' : ''}">${{ closed: 'Closed', open: 'Open', half: 'Half-open' }[s]}</span>`).join('<i aria-hidden="true">→</i>')}</div>
        <p class="fails">Failed in a row: ${'<b>✕</b>'.repeat(st.fails)}${'<i>○</i>'.repeat(Math.max(0, 3 - st.fails))} <span>trips at 3</span></p>
        <div class="stats">
          <div><b>${st.served}</b><span>dosas served</span></div>
          <div><b>${st.idli}</b><span>offered idli</span></div>
        </div>
        <div class="sim-row">
          <button type="button" class="sim-btn" data-burner="${broken ? 'fix' : 'break'}">${broken ? 'Fix the burner' : 'Break the dosa burner'}</button>
          <button type="button" class="sim-link" data-read="breaker">Read about circuit breakers</button>
        </div>`);
    }
    render();
    panel.onclick = (e) => {
      const b = e.target.closest('button'); const d = { ...b?.dataset };
      if (!b) return;
      if (d.read) cafe.openCard(d.read, true);
      if (d.auto) { autoplay = !autoplay; render(); }
      if (d.burner === 'break') breakIt();
      if (d.burner === 'fix') fixIt();
    };

    function breakIt() {
      broken = true; next = null; st.log = 'The burner has gone out. Orders still go to the station, and they fail.'; dosaGlow.color.set('#3a3330');
      story(K, 'The dosa burner breaks', 'Orders still go to the station, and each one fails. Customers wait, then get nothing.', 'bad');
      shots.burner(); spot(3.85, 1.5, 0.9); render();
    }
    function fixIt() {
      broken = false; next = null; dosaGlow.color.set(C.honey); st.log = 'The burner is fixed, but the breaker does not know yet. It will find out on its next test order.';
      story(K, 'Someone fixes the burner', 'The breaker doesn’t know yet. After a pause it will check by itself.', 'ok');
      shots.burner(); spot(3.85, 1.5, 0.9); render();
    }
    // on its own: break the burner, fix it a little after the breaker trips, and break it again once all is well
    let next = { at: performance.now() + (reduce ? 500 : 4500), fn: breakIt };
    const from = V(8.4, 1.5, 5.85), to = V(3.85, 1.5, 1.4);
    const flyer = add(new THREE.Group());
    const fslip = rbox(0.36, 0.48, 0.025, C.paper, { r: 0.008 });
    flyer.add(fslip);
    flyer.visible = false;
    function fly(a, b, ms) {
      return new Promise((res) => {
        const t0 = performance.now();
        flyer.visible = true;
        const tick = () => {
          if (my !== run) return res(false);
          const u = clamp((performance.now() - t0) / (reduce ? 1 : ms), 0, 1);
          flyer.position.lerpVectors(a, b, ease(u));
          flyer.position.y += Math.sin(u * Math.PI) * 0.8;
          if (u < 1) requestAnimationFrame(tick); else res(true);
        };
        tick();
      });
    }
    (async () => {
      let openedAt = 0;
      while (my === run) {
        if (!(await wait(1900))) return;
        if (!autoplay) continue;
        if (next && performance.now() > next.at) next.fn();
        if (st.state === 'open') {
          // fail fast: no ticket goes to the station
          st.idli++;
          bubble(D.waiter, 'Out of dosa. Idli instead?', 'no', 1500);
          story(K, 'Open: answer fast, offer idli', 'The waiter doesn’t even try the broken station. Customers get an answer straight away, and something else to eat.', 'warn');
          shots.waiter(); spot(0, 0, 0.8, D.waiter);
          st.log = 'The waiter does not even try the dosa station. Customers get an answer straight away, and an idli.';
          render();
          if (performance.now() - openedAt > 9000) {
            st.state = 'half'; st.log = 'After a pause, the breaker lets one dosa order through to test the burner.';
            story(K, 'Half-open: try one test order', 'After a pause, the breaker lets one dosa order through, to see if the station works again.', 'warn');
            shots.mid(); spot(1.95, 0.7, 0.8); render();
          }
          continue;
        }
        if (!(await fly(from, to, 900))) return;
        if (broken) {
          flyer.visible = false;
          bubble({ position: V(3.85, 0, 1.4) }, '✕ Failed', 'bad', 1100);
          if (st.state === 'half') {
            st.state = 'open'; openedAt = performance.now(); st.log = 'The test order failed, so the breaker opens again for another pause.'; D.breakerLever.rotation.z = -0.9;
            story(K, 'The test failed: open again', 'Still broken, so the breaker waits a little longer before the next test.', 'no');
            shots.box(); spot(1.95, 0.7, 0.8); render(); continue;
          }
          st.fails++;
          if (st.fails < 3) story(K, `Order failed: ${st.fails} of 3`, 'The breaker counts failures in a row. At 3, it trips.', 'bad');
          if (st.fails >= 3) {
            st.state = 'open';
            openedAt = performance.now();
            next = { at: openedAt + 7000, fn: fixIt };
            D.breakerLever.rotation.z = -0.9;
            st.log = 'Three failures in a row. The breaker trips: dosa orders stop going to the station, so cooks and customers stop waiting on it.';
            story(K, '3 fails in a row: the breaker trips', 'The breaker is now open. Dosa orders stop going to the broken station at all, so nobody waits on it.', 'no');
            shots.box(); spot(1.95, 0.7, 0.8);
          }
          render();
        } else {
          if (!(await fly(to, from, 800))) return;
          flyer.visible = false;
          st.served++;
          if (st.state === 'half') {
            st.state = 'closed'; st.fails = 0; D.breakerLever.rotation.z = 0; st.log = 'The test order worked. The breaker closes and dosa orders flow again.'; next = { at: performance.now() + 11000, fn: breakIt };
            story(K, 'The test worked: closed again', 'Dosa orders flow to the station as normal. The breaker keeps watching.', 'ok');
            shots.mid(); spot(3.85, 1.5, 0.9);
          }
          else { st.fails = 0; if (!st.log.startsWith('The burner is fixed')) st.log = 'Dosa orders go to the dosa station as normal.'; }
          render();
        }
      }
    })();
  }

  // ───────── a kitchen at work: cooks shuffle along their stations, turn to the prep counter, and cook
  const rnd = (a, b) => a + Math.random() * (b - a);
  const crew = D.cooks.map((c, k) => ({ obj: c, home: c.position.x, gx: c.position.x, gz: c.position.z, face: Math.PI, wait: 0.6 + k * 0.9, k }));
  const chefSpots = [[14.4, 4.4, -1.2], [13.4, 2.5, Math.PI], [15.1, 3.0, -2.2], [13.9, 4.6, -0.6]];
  const head = { obj: D.chef, i: 0, wait: 2, k: 7 };
  function turnTo(o, a, dt) {
    let d = a - o.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    o.rotation.y += d * Math.min(1, dt * 6);
  }
  function workArms(o, t, k, on, style = 'cook') {
    const arms = o.userData.arms;
    if (!arms) return;
    arms.forEach((a, s) => {
      const want = !on ? 0 : style === 'point' ? (s === 1 ? -1.4 + Math.sin(t * 2 + k) * 0.15 : 0) : -0.75 + Math.sin(t * 7 + k + s * 2.2) * 0.35;
      a.rotation.x += (want - a.rotation.x) * 0.15;
    });
  }
  function stepTo(o, gx, gz, dt, speed) {
    const p = o.position, d = Math.hypot(gx - p.x, gz - p.z);
    if (d < 0.04) return false;
    const st = Math.min(d, speed * dt);
    p.x += ((gx - p.x) / d) * st;
    p.z += ((gz - p.z) / d) * st;
    turnTo(o, Math.atan2(gx - p.x, gz - p.z), dt * 2);
    return true;
  }
  function kitchenAtWork(dt, t) {
    if (reduce) return;
    const rushing = mode === 'rush';
    for (const c of crew) {
      if (rushing) { c.gx = c.home; c.gz = 2.2; c.face = Math.PI; }
      const moving = stepTo(c.obj, c.gx, c.gz, dt, 1.1);
      legs(c.obj, t, moving);
      if (!moving) turnTo(c.obj, c.face, dt);
      workArms(c.obj, t, c.k, !moving && (!rushing || c.obj.userData.cooking));
      c.wait -= dt;
      if (c.wait <= 0 && !moving && !rushing) {
        // mostly cook at the station; now and then turn round to grab something from the prep counter
        const toPrep = Math.random() < 0.35;
        c.gx = clamp(c.home + rnd(-0.6, 0.6), 2.0, 13.6);
        c.gz = toPrep ? 2.5 : 2.2;
        c.face = toPrep ? 0 : Math.PI;
        c.wait = rnd(2.2, 5);
      }
    }
    // the head chef paces; in rush hour he stands by the rail and hands out tickets
    const h = head, [hx, hz, hf] = rushing ? [13.2, 4.7, -Math.PI / 2] : chefSpots[h.i];
    const moving = stepTo(h.obj, hx, hz, dt, rushing ? 1.6 : 0.9);
    legs(h.obj, t, moving);
    h.point = Math.max(0, (h.point || 0) - dt);
    if (!moving && !(rushing && h.point > 0)) turnTo(h.obj, hf, dt);
    workArms(h.obj, t, h.k, !moving && (!rushing || h.point > 0), 'point');
    h.wait -= dt;
    if (h.wait <= 0 && !moving && !rushing) { h.i = (h.i + 1) % chefSpots.length; h.wait = rnd(2.5, 4.5); }
    // extra cooks cook too, once they're at their place
    for (const c of [D.extraCook, extra2]) if (c.visible) workArms(c, t, 3, c.userData.ready && c.userData.cooking);
    D.anchors.chef.set(h.obj.position.x, 2.7, h.obj.position.z);
  }

  // ───────── every frame
  cafe.onFrame((dt, t) => {
    kitchenAtWork(dt, t);
    // walkers
    for (const a of actors) {
      if (a.my !== run) { actors.delete(a); continue; }
      if (!autoplay && mode !== 'explore') { legs(a.obj, t, false); continue; }
      const p = a.obj.position;
      const goal = a.path[0];
      const d = Math.hypot(goal.x - p.x, goal.z - p.z);
      if (d < 0.05) {
        a.path.shift();
        if (!a.path.length) { actors.delete(a); legs(a.obj, t, false); a.res(true); }
        continue;
      }
      const s = Math.min(d, a.speed * dt * (reduce ? 4 : 1));
      p.x += ((goal.x - p.x) / d) * s;
      p.z += ((goal.z - p.z) / d) * s;
      a.obj.rotation.y = Math.atan2(goal.x - p.x, goal.z - p.z);
      legs(a.obj, t, true);
    }
    // the order ticket hops between stops
    if (ticket.parent && ticket.visible) {
      hop.t = Math.min(1, hop.t + dt / 0.9);
      const u = ease(hop.t);
      ticket.position.lerpVectors(hop.from, hop.to, u);
      ticket.position.y += Math.sin(u * Math.PI) * 1.1;
      slip.rotation.y = Math.sin(t * 1.4) * 0.6 + 0.7;
      plate.rotation.y = t * 0.6;
      halo.position.y = -0.45;
      halo.material.opacity = 0.55 + Math.sin(t * 4) * 0.3;
    }
    for (const w of tweens) {
      if (w.my !== run) { tweens.delete(w); continue; }
      if (!autoplay) continue;
      w.t = Math.min(1, w.t + dt / w.dur);
      const u = ease(w.t);
      w.obj.position.lerpVectors(w.a, w.b, u);
      w.obj.position.y += Math.sin(u * Math.PI) * 0.7;
      if (w.t >= 1) { tweens.delete(w); w.res(true); }
    }
    if (rushTick && mode === 'rush') rushTick(dt);
    D.anchors.rush.set(D.extraCook.position.x, 2.6, D.extraCook.position.z);
    // smoke from a broken burner
    smoke.forEach((s, k) => {
      s.visible = broken && mode === 'breaker';
      if (!s.visible) return;
      const u = (t * 0.45 + k / smoke.length) % 1;
      s.position.set(3.85 + Math.sin(k * 2.1 + t) * 0.25, 1.3 + u * 2.2, 0.8 + Math.cos(k * 1.3) * 0.2);
      s.scale.setScalar(0.5 + u * 1.2);
      s.material.opacity = 0.55 * (1 - u);
    });
    // the story's ring and counters
    if (ring.visible) {
      const o = ringAt.obj?.position;
      ring.position.set(o ? o.x : ringAt.x, 0.05, o ? o.z : ringAt.z);
      ring.scale.setScalar(ringAt.r * (1 + Math.sin(t * 3) * 0.06));
      ring.material.opacity = 0.55 + Math.sin(t * 3) * 0.25;
    }
    for (const b of badges.values()) {
      const s = cafe.toScreen(b.pos());
      b.el.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -100%)`;
    }
    // speech tags
    const now = performance.now();
    for (const b of bubbles) {
      if (now > b.until) { b.el.remove(); bubbles.delete(b); continue; }
      const o = b.obj.position;
      const s = cafe.toScreen(V(o.x, (b.obj.position.y || 0) + 2.4, o.z));
      b.el.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -100%)`;
    }
  });

  // reset when the intro is replayed or the page is left
  document.addEventListener('click', (e) => { if (e.target.closest('[data-cam="replay"]')) setMode('explore'); });
}
