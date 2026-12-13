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
    return new Promise((res) => actors.add({ obj, path: path.map(([x, z]) => V(x, 0, z)), speed, res, my }));
  }
  const extras = new Set(); // meshes a simulation added, removed when it ends
  function add(obj) { scene.add(obj); extras.add(obj); return obj; }
  function clearExtras() {
    for (const o of extras) scene.remove(o);
    extras.clear();
    actors.clear();
    for (const b of bubbles) b.el.remove();
    bubbles.clear();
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
    cafe.shift(m === 'explore' || cafe.isPhone() ? 0 : 190);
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
      if (!dish) return later(2200, () => pick(dishes[served % dishes.length].id));
      const r = route();
      if (r[i].spot === 'prep' && branch === null) return later(3800, () => { branch = served % 2 ? 'hit' : 'miss'; go(i); });
      if (i === r.length - 1) return later(5200, again);
      later(4400, () => go(i + 1));
    }
    function pick(id) { dish = dishes.find((x) => x.id === id); food.material.color.set(foodColour[dish.id]); go(0); }
    function again() { served++; dish = null; branch = null; i = 0; no++; ticket.visible = false; cafe.mark(null); cafe.aim(V(8, 0.6, 7), { zoom: 0.9 }); render(); }
    add(ticket);
    ticket.visible = false;
    cafe.aim(V(8, 0.6, 7), { zoom: 0.9 });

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
      cafe.aim(V(p.x, 0.6, p.z), { zoom: cafe.isPhone() ? 0.62 : 0.55 });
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
  const COOK = 0.85; // tickets a cook finishes each second
  function rushMode() {
    const my = run;
    const fresh = () => ({ t: 0, queue: 3, cooks: 3, coolDown: 0, idle: 0, phase: 'ready', log: '' });
    let st = fresh();
    const spots = [[8.4, 2.6], [11.4, 2.6]];
    const extraCooks = [D.extraCook, extra2];
    cafe.aim(V(8.4, 0.6, 6.6), { zoom: cafe.isPhone() ? 0.95 : 0.9, el: 52 });

    // a line of hungry people outside, as long as the queue
    const crowd = [];
    for (let k = 0; k < 7; k++) {
      const p = add(person({ body: [C.rose, C.honey, C.burgundy, C.navySoft, C.leaf][k % 5], skin: C.skin[k % 5], hair: C.navyDeep }));
      p.position.set(-0.75, 0, 9.7 - k * 0.72);
      p.rotation.y = Math.PI;
      p.visible = false;
      crowd.push(p);
    }

    function arrivalRate(t) {
      if (t < 3) return 1.6;
      if (t < 30) return 3.4; // lunch
      return 1.2;
    }
    function render() {
      const wait = st.queue / (st.cooks * COOK);
      patch(panel, `
        <p class="sim-kicker">Rush hour · Autoscaling</p>
        ${autoRow()}
        <h2 class="sim-title">${esc({ ready: 'Lunch is about to hit', rush: 'Orders are coming in faster', scale: 'The head chef calls in a cook', drain: 'The queue is draining', calm: 'Lunch is over', done: 'Back to normal' }[st.phase])}</h2>
        <p class="sim-text">${esc(st.log)}</p>
        <div class="stats">
          <div><b>${Math.round(st.queue)}</b><span>on the rail</span></div>
          <div><b>${wait < 1 ? '<1' : Math.round(wait)}s</b><span>wait for food</span></div>
          <div><b>${st.cooks}</b><span>cooks on</span></div>
        </div>
        <div class="rail-meter" aria-hidden="true">${Array.from({ length: 24 }, (_, k) => `<i class="${k < Math.round(st.queue) ? (k >= 8 ? 'hot' : 'on') : ''}"></i>`).join('')}</div>
        <p class="meter-key"><span>Call a cook at 8</span></p>
        <div class="sim-row">
          <button type="button" class="sim-btn" data-rush="go">${st.phase === 'ready' ? 'Start the rush' : 'Run it again'}</button>
          <button type="button" class="sim-link" data-read="rush">Read about autoscaling</button>
        </div>`);
    }
    st.log = 'Three cooks keep up on a normal day. Lunch starts in a moment: watch the ticket rail.';
    render();
    setTimeout(() => { if (my === run && !started && autoplay) runRush(); }, reduce ? 300 : 2200);
    panel.onclick = (e) => {
      const b = e.target.closest('button'); const d = { ...b?.dataset };
      if (d.auto) { autoplay = !autoplay; if (autoplay && !started) runRush(); render(); return; }
      if (d.rush) runRush();
      if (d.read) cafe.openCard(d.read, true);
    };

    let last = 0;
    let started = false;
    function runRush() {
      st = fresh();
      actors.clear();
      for (const c of extraCooks) c.visible = false;
      started = true; st.phase = 'rush'; st.log = 'Customers keep arriving. Tickets clip on to the rail faster than three cooks can clear them.'; render(); }
    rushTick = (dt) => {
      if (my !== run || !started || !autoplay) return;
      st.t += dt;
      if (st.phase === 'done') { st.rest = (st.rest || 0) + dt; if (st.rest > 7) return runRush(); }
      st.queue = Math.max(0, st.queue + (arrivalRate(st.t) - st.cooks * COOK) * dt);
      st.coolDown -= dt;
      if (st.queue > 8 && st.coolDown <= 0 && st.cooks < 5) {
        const c = extraCooks[st.cooks - 3];
        const [x, z] = spots[st.cooks - 3];
        c.visible = true;
        c.position.set(17.2, 0, 2.7);
        walk(c, [[15.4, 2.7], [x, z]], 2.2).then(() => { c.rotation.y = Math.PI; });
        st.cooks++;
        st.coolDown = 6;
        st.phase = 'scale';
        st.log = st.cooks === 4
          ? 'More than 8 tickets on the rail, so the head chef calls in a cook. In the cloud, a new server starts when the load crosses a line.'
          : 'Still more than 8. Another cook comes in. Scaling happens in steps, with a pause to see if the last step was enough.';
      }
      if (st.phase === 'scale' && st.coolDown < 3.5 && st.queue < 8) { st.phase = 'drain'; st.log = 'With more hands, tickets leave the rail faster than they arrive.'; }
      if (st.t > 30 && st.phase !== 'calm' && st.phase !== 'done') { st.phase = 'calm'; st.log = 'The lunch crowd thins out.'; }
      if (st.queue < 0.5 && st.t > 30) {
        st.idle += dt;
        if (st.idle > 2.5 && st.cooks > 3) {
          st.idle = 0;
          st.cooks--;
          const c = extraCooks[st.cooks - 3];
          walk(c, [[15.4, 2.7], [17.2, 2.7]], 2.2).then(() => (c.visible = false));
          st.phase = st.cooks === 3 ? 'done' : 'calm';
          st.log = st.cooks === 3 ? 'The extra cooks go home. That’s scaling in: you only pay for servers while you need them.' : 'Quiet again, so one extra cook clocks off.';
        }
      }
      D.tickets.forEach((tk, k) => (tk.visible = k < Math.round(st.queue)));
      const outside = clamp(Math.round((st.queue - 4) / 2), 0, crowd.length);
      crowd.forEach((p, k) => (p.visible = k < outside));
      last += dt;
      if (last > 0.25) { last = 0; render(); }
    };
  }
  let rushTick = null;

  // ───────── 3. The bouncer (firewall and rate limiting)
  function doorMode() {
    const my = run;
    const rules = { banned: true, group: true };
    const tally = { in: 0, out: 0, trouble: 0 };
    const log = [];
    cafe.aim(V(1.2, 0.6, 10.4), { zoom: cafe.isPhone() ? 0.5 : 0.42, el: 40 });
    const bouncer = scene.children.find((o) => o.userData.concept === 'bouncer');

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
    panel.onchange = (e) => { const r = e.target.dataset.rule; if (r) { rules[r] = e.target.checked; render(); } };

    const kinds = [
      { kind: 'guest', body: C.rose }, { kind: 'guest', body: C.honey }, { kind: 'banned' },
      { kind: 'guest', body: C.leaf }, { kind: 'group' }, { kind: 'guest', body: C.navySoft }, { kind: 'banned' }, { kind: 'guest', body: C.rose },
    ];
    let group = 0;
    async function arrive(k, n) {
      const look = k.kind === 'banned' ? { body: C.navyDeep, hair: C.burgundy } : k.kind === 'group' ? { body: '#8f8a84', hair: '#6d6863' } : { body: k.body, hair: C.navyDeep };
      const p = add(person({ ...look, skin: C.skin[n % 5] }));
      p.position.set(-5.4, 0, 13.6);
      if (!(await walk(p, [[-1.2, 11.3], [0.7, 11.3], [1.9, 10.5]], 1.9).then(() => my === run))) return;
      if (bouncer) bouncer.rotation.y = Math.atan2(p.position.x - 1.2, p.position.z - 9.4);
      p.rotation.y = Math.atan2(1.2 - p.position.x, 9.4 - p.position.z);
      if (!(await wait(700))) return;
      let ok = true, why = '';
      if (k.kind === 'banned' && rules.banned) { ok = false; why = 'on the banned list'; }
      if (k.kind === 'group') { group++; if (rules.group && group > 2) { ok = false; why = 'third from the same group'; } }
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
      if (my === run) { scene.remove(p); extras.delete(p); }
    }
    (async () => {
      for (let n = 0; my === run; n++) {
        while (!autoplay) if (!(await wait(400))) return;
        const k = kinds[n % kinds.length];
        if (k.kind === 'group') {
          group = 0;
          for (let g = 0; g < 4; g++) { arrive(k, n + g); if (!(await wait(650))) return; }
          if (!(await wait(3200))) return;
        } else {
          arrive(k, n);
          if (!(await wait(2600))) return;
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
    cafe.aim(V(5.2, 0.6, 4), { zoom: cafe.isPhone() ? 0.62 : 0.5, el: 42 });
    function render() {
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

    function breakIt() { broken = true; next = null; st.log = 'The burner has gone out. Orders still go to the station, and they fail.'; dosaGlow.color.set('#3a3330'); render(); }
    function fixIt() { broken = false; next = null; dosaGlow.color.set(C.honey); st.log = 'The burner is fixed, but the breaker does not know yet. It will find out on its next test order.'; render(); }
    // on its own: break the burner, fix it a little after the breaker trips, and break it again once all is well
    let next = { at: performance.now() + (reduce ? 500 : 3000), fn: breakIt };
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
        if (!(await wait(1300))) return;
        if (!autoplay) continue;
        if (next && performance.now() > next.at) next.fn();
        if (st.state === 'open') {
          // fail fast: no ticket goes to the station
          st.idli++;
          bubble(D.waiter, 'Out of dosa. Idli instead?', 'no', 1500);
          st.log = 'The waiter does not even try the dosa station. Customers get an answer straight away, and an idli.';
          render();
          if (performance.now() - openedAt > 6500) { st.state = 'half'; st.log = 'After a pause, the breaker lets one dosa order through to test the burner.'; render(); }
          continue;
        }
        if (!(await fly(from, to, 900))) return;
        if (broken) {
          flyer.visible = false;
          bubble({ position: V(3.85, 0, 1.4) }, '✕ Failed', 'bad', 1100);
          if (st.state === 'half') { st.state = 'open'; openedAt = performance.now(); st.log = 'The test order failed, so the breaker opens again for another pause.'; D.breakerLever.rotation.z = -0.9; render(); continue; }
          st.fails++;
          if (st.fails >= 3) {
            st.state = 'open';
            openedAt = performance.now();
            next = { at: openedAt + 4500, fn: fixIt };
            D.breakerLever.rotation.z = -0.9;
            st.log = 'Three failures in a row. The breaker trips: dosa orders stop going to the station, so cooks and customers stop waiting on it.';
          }
          render();
        } else {
          if (!(await fly(to, from, 800))) return;
          flyer.visible = false;
          st.served++;
          if (st.state === 'half') { st.state = 'closed'; st.fails = 0; D.breakerLever.rotation.z = 0; st.log = 'The test order worked. The breaker closes and dosa orders flow again.'; next = { at: performance.now() + 8000, fn: breakIt }; }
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
    for (const c of crew) {
      const moving = stepTo(c.obj, c.gx, c.gz, dt, 1.1);
      legs(c.obj, t, moving);
      if (!moving) turnTo(c.obj, c.face, dt);
      workArms(c.obj, t, c.k, !moving);
      c.wait -= dt;
      if (c.wait <= 0 && !moving) {
        // mostly cook at the station; now and then turn round to grab something from the prep counter
        const toPrep = Math.random() < 0.35;
        c.gx = clamp(c.home + rnd(-0.6, 0.6), 2.0, 13.6);
        c.gz = toPrep ? 2.5 : 2.2;
        c.face = toPrep ? 0 : Math.PI;
        c.wait = rnd(2.2, 5);
      }
    }
    const h = head, [hx, hz, hf] = chefSpots[h.i];
    const moving = stepTo(h.obj, hx, hz, dt, 0.9);
    legs(h.obj, t, moving);
    if (!moving) turnTo(h.obj, hf, dt);
    workArms(h.obj, t, h.k, !moving, 'point');
    h.wait -= dt;
    if (h.wait <= 0 && !moving) { h.i = (h.i + 1) % chefSpots.length; h.wait = rnd(2.5, 4.5); }
    // extra cooks in rush hour cook too, once they're at their place
    for (const c of [D.extraCook, extra2]) if (c.visible) workArms(c, t, 3, ![...actors].some((a) => a.obj === c));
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
