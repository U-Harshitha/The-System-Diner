// The walk-in café: scroll to walk from the street to your table, look around with arrows or a drag,
// tap anything to hear what it is, then read the full page in the menu.
import * as THREE from 'three';
import { buildWorld } from './world.js';
import { C } from './palette.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export async function startCafe({ concepts, courses, voices, pinLabels = {} }) {
  const byId = Object.fromEntries(concepts.map((c) => [c.id, c]));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const phone = matchMedia('(max-width: 760px)').matches;

  // fonts first, so the painted signs use them
  await Promise.all([
    document.fonts.load('600 120px "Cormorant Garamond"'),
    document.fonts.load('italic 600 84px "Cormorant Garamond"'),
    document.fonts.load('italic 500 92px "Cormorant Garamond"'),
    document.fonts.load('500 34px "Inter Variable"'),
  ]).catch(() => {});

  // ───────── renderer, scene, camera
  const canvas = $('#cafe-canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.6 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(phone ? 62 : 50, 1, 0.1, 120);
  const W = buildWorld(scene);

  // light: a hemisphere for the soft clay look, a sun for crisp shadows, warm fill inside
  const hemi = new THREE.HemisphereLight('#fff6ea', '#8f7a68', 1.0);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff1dc', 2.4);
  sun.position.set(-9, 14, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 50 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 4;
  scene.add(sun);
  const inside = new THREE.PointLight('#ffd9a0', 1.2, 16, 1.4);
  inside.position.set(0, 3.6, -5);
  scene.add(inside);

  // ───────── day and night
  const hour = new Date().getHours();
  let night = hour < 7 || hour >= 19;
  function applyTime() {
    const sky = night ? new THREE.Color(C.navyDeep) : new THREE.Color('#eadccb');
    scene.background = sky;
    scene.fog = new THREE.Fog(sky, 26, 70);
    hemi.color.set(night ? '#5b6a94' : '#fff6ea');
    hemi.groundColor.set(night ? '#2a2233' : '#8f7a68');
    hemi.intensity = night ? 0.55 : 1.0;
    sun.color.set(night ? '#8fa2d6' : '#fff1dc');
    sun.intensity = night ? 0.35 : 3.0;
    inside.intensity = night ? 3.2 : 2.4;
    W.night.forEach((l) => (l.intensity = night ? 2.6 : 0.6));
    W.pendants.forEach((m) => (m.emissiveIntensity = night ? 1.4 : 0.25));
    W.lampLight.intensity = night ? 9 : 0;
    W.lampBulb.emissiveIntensity = night ? 2.5 : 0.1;
    renderer.toneMappingExposure = night ? 1.25 : 1.05;
    document.documentElement.dataset.time = night ? 'night' : 'day';
    $('#time-btn').setAttribute('aria-label', night ? 'Switch to day' : 'Switch to night');
    $('#time-btn').dataset.state = night ? 'night' : 'day';
  }
  applyTime();

  // ───────── the walk: camera positions and where it looks, keyed to scroll
  const stops = [
    { p: [0, 2.4, 13.5], l: [0, 2.1, 0], at: 0, ch: ['01', 'The street', 'network'] },
    { p: [0.4, 2.3, 9.5], l: [0, 3.3, 0], at: 0.16, ch: ['02', 'Finding the café', 'sign'] },
    { p: [0.2, 1.65, 4.2], l: [0, 1.5, 0], at: 0.34, ch: ['03', 'The way in', 'door'] },
    { p: [0.2, 1.65, 0.7], l: [-1.5, 1.5, -1.6], at: 0.52, ch: ['04', 'At the door', 'bouncer'] },
    { p: [0.3, 1.65, -0.9], l: [1.7, 1.3, -2.8], at: 0.7, ch: ['05', 'The host stand', 'host'] },
    { p: [-0.6, 1.62, -2.6], l: [-1.6, 1.0, -4.4], at: 0.86, ch: ['06', 'To your table', 'waiter'] },
    { p: [-1.6, 1.22, -3.6], l: [-0.6, 1.25, -9], at: 1, ch: ['07', 'Seated. The kitchen is ahead', 'pass'] },
  ];
  const posCurve = new THREE.CatmullRomCurve3(stops.map((s) => new THREE.Vector3(...s.p)), false, 'centripetal');
  const lookCurve = new THREE.CatmullRomCurve3(stops.map((s) => new THREE.Vector3(...s.l)), false, 'centripetal');
  // map scroll progress onto the curve so each stop lands at its `at`
  function curveT(p) {
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i], b = stops[i + 1];
      if (p <= b.at) return (i + (p - a.at) / (b.at - a.at)) / (stops.length - 1);
    }
    return 1;
  }

  let target = 0; // scroll progress
  let prog = 0; // eased progress
  const track = $('#walk-track');
  function readScroll() {
    const max = track.offsetHeight - innerHeight;
    target = Math.min(1, Math.max(0, scrollY / Math.max(1, max)));
  }
  addEventListener('scroll', readScroll, { passive: true });

  // ───────── looking around: arrows, on-screen pad, drag
  let yaw = 0, pitch = 0, yawT = 0, pitchT = 0;
  const clampLook = () => { yawT = Math.max(-1.2, Math.min(1.2, yawT)); pitchT = Math.max(-0.45, Math.min(0.45, pitchT)); };
  function look(dx, dy) { yawT += dx; pitchT += dy; clampLook(); }
  addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea, .menu-book')) return;
    const k = { ArrowLeft: [0.22, 0], ArrowRight: [-0.22, 0], ArrowUp: [0, 0.12], ArrowDown: [0, -0.12] }[e.key];
    if (k) { e.preventDefault(); look(...k); }
    if (e.key === 'Escape') { closeSay(); closeMenu(); }
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-look]');
    if (!b) return;
    const d = b.dataset.look;
    if (d === 'center') { yawT = 0; pitchT = 0; return; }
    look(...({ left: [0.3, 0], right: [-0.3, 0], up: [0, 0.15], down: [0, -0.15] })[d]);
  });
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, moved: 0, yaw: yawT, pitch: pitchT, id: e.pointerId }; });
  addEventListener('pointermove', (e) => {
    if (drag && e.pointerId === drag.id) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.moved = Math.max(drag.moved, Math.hypot(dx, dy));
      if (drag.moved > 6 && (e.pointerType === 'mouse' || Math.abs(dx) > Math.abs(dy))) {
        yawT = drag.yaw + dx * 0.004;
        pitchT = drag.pitch + dy * 0.003;
        clampLook();
      }
    } else hover(e);
  });
  addEventListener('pointerup', (e) => {
    if (drag && e.pointerId === drag.id && drag.moved < 6) pick(e);
    drag = null;
  });

  // ───────── picking things
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function hit(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const h = ray.intersectObjects(W.clickables, true)[0];
    if (!h) return null;
    let o = h.object;
    while (o && !o.userData.concept) o = o.parent;
    return o;
  }
  let hovered = null;
  function hover(e) {
    if (e.pointerType !== 'mouse') return;
    const o = hit(e);
    if (o === hovered) return;
    hovered = o;
    canvas.style.cursor = o ? 'pointer' : 'grab';
    const tip = $('#tip');
    if (o) {
      const c = byId[o.userData.concept];
      tip.textContent = pinLabels[c.id]?.[0] ?? c.kitchen.replace(/^The /, '');
      tip.hidden = false;
    } else tip.hidden = true;
  }
  addEventListener('pointermove', (e) => {
    const tip = $('#tip');
    if (!tip.hidden) tip.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 14}px)`;
  });

  // ───────── the dialogue box above the thing
  let saying = null; // { obj, concept }
  const say = $('#say');
  function pick(e) {
    const o = hit(e);
    if (!o) return closeSay();
    openSay(o);
  }
  function openSay(o) {
    const c = byId[o.userData.concept];
    saying = { obj: o, concept: c };
    const v = voices[c.id] || c.k;
    say.innerHTML = `
      <p class="say-who"><span>${esc(pinLabels[c.id]?.[0] ?? c.kitchen.replace(/^The /, ''))}</span><b>${esc(c.cloud)}</b></p>
      <p class="say-line">${esc(v)}</p>
      <div class="say-actions">
        <button type="button" class="say-more" data-menu="${c.id}">Read it in the menu <span aria-hidden="true">→</span></button>
        <button type="button" class="say-close" aria-label="Close">×</button>
      </div>`;
    say.hidden = false;
    say.classList.remove('in');
    void say.offsetWidth;
    say.classList.add('in');
    placeSay();
  }
  function closeSay() { saying = null; say.hidden = true; }
  const v3 = new THREE.Vector3();
  function placeSay() {
    if (!saying) return;
    const o = saying.obj;
    o.getWorldPosition(v3);
    v3.y = (o.userData.anchorY ?? 2) + (o.parent === scene ? 0 : 0);
    if (o === W.door) v3.x += 0.65;
    v3.project(camera);
    const behind = v3.z > 1;
    const x = (v3.x * 0.5 + 0.5) * innerWidth;
    const y = (-v3.y * 0.5 + 0.5) * innerHeight;
    const w = say.offsetWidth, h = say.offsetHeight;
    const cx = Math.max(12 + w / 2, Math.min(innerWidth - 12 - w / 2, x));
    const cy = Math.max(70 + h, Math.min(innerHeight - 90, y));
    say.style.transform = `translate(${cx - w / 2}px, ${cy - h - 14}px)`;
    say.style.setProperty('--tail', `${Math.max(18, Math.min(w - 18, x - (cx - w / 2)))}px`);
    say.classList.toggle('offscreen', behind || x < -40 || x > innerWidth + 40);
  }
  say.addEventListener('click', (e) => { if (e.target.closest('.say-close')) closeSay(); });

  // ───────── the menu: a book that opens to the full page
  const book = $('#menu-book');
  const order = concepts.map((c) => c.id);
  let page = null;
  function openMenu(id) {
    page = id;
    const c = byId[id];
    const course = courses.find((x) => x.id === c.course);
    const n = concepts.filter((x) => x.course === c.course).indexOf(c) + 1;
    const i = order.indexOf(id);
    const prev = byId[order[(i - 1 + order.length) % order.length]];
    const next = byId[order[(i + 1) % order.length]];
    $('.book-pages', book).innerHTML = `
      <article class="leaf left">
        <p class="course">${esc(course.title)} <span>No. ${String(n).padStart(2, '0')}</span></p>
        <h2>${esc(c.kitchen)}</h2>
        <p class="rule" aria-hidden="true"><i></i>✦<i></i></p>
        <p class="kicker">In the kitchen</p>
        <p class="body">${esc(c.k)}</p>
        ${c.note ? `<p class="kicker">Where I’ve seen it</p><p class="note">“${esc(c.note)}”</p>` : ''}
      </article>
      <article class="leaf right">
        <p class="course">In the cloud</p>
        <h2 class="cloud">${esc(c.cloud)}</h2>
        <p class="rule" aria-hidden="true"><i></i>✦<i></i></p>
        <p class="body">${esc(c.c)}</p>
        <p class="kicker">You’ll meet it as</p>
        <p class="body small">${esc(c.seen)}</p>
        <nav class="turn">
          <button type="button" data-menu="${prev.id}">← ${esc(prev.kitchen)}</button>
          <button type="button" data-menu="${next.id}">${esc(next.kitchen)} →</button>
        </nav>
      </article>`;
    if (book.hidden) {
      book.hidden = false;
      book.classList.remove('open');
      void book.offsetWidth;
      book.classList.add('open');
      $('.book-close', book).focus({ preventScroll: true });
    } else {
      const pages = $('.book-pages', book);
      pages.classList.remove('turn-in');
      void pages.offsetWidth;
      pages.classList.add('turn-in');
    }
  }
  function closeMenu() { if (!book.hidden) { book.hidden = true; page = null; } }
  document.addEventListener('click', (e) => {
    const m = e.target.closest('[data-menu]');
    if (m) return openMenu(m.dataset.menu);
    if (e.target.closest('.book-close') || e.target === book) closeMenu();
  });

  // ───────── buttons in the bar
  $('#time-btn').addEventListener('click', () => { night = !night; applyTime(); });
  let above = false, aboveT = 0;
  $('#above-btn').addEventListener('click', () => {
    above = !above;
    $('#above-btn').setAttribute('aria-pressed', String(above));
    $('#above-btn').textContent = above ? 'Walk back in' : 'View from above';
    closeSay();
  });

  // ───────── chapter captions
  const capNum = $('#cap-num'), capTitle = $('#cap-title'), capHint = $('#cap-hint');
  let chapter = -1;
  function updateChapter(p) {
    let i = 0;
    for (let k = 0; k < stops.length; k++) if (p >= stops[k].at - 0.06) i = k;
    if (i === chapter) return;
    chapter = i;
    const [num, title, id] = stops[i].ch;
    capNum.textContent = num;
    capTitle.textContent = title;
    capHint.innerHTML = `Tap the <button type="button" class="hint-link" data-say="${id}">${esc((pinLabels[id]?.[0] ?? byId[id].kitchen).replace(/^the /i, '').toLowerCase())}</button> to meet it`;
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-say]');
    if (!b) return;
    const o = W.clickables.find((x) => x.userData.concept === b.dataset.say);
    if (o) openSay(o);
  });

  // ───────── frame loop
  const camPos = new THREE.Vector3(), lookAt = new THREE.Vector3(), dir = new THREE.Vector3();
  const abovePos = new THREE.Vector3(15, 17, 12), aboveLook = new THREE.Vector3(0, 0, -5);
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 66 : 50;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();
  readScroll();
  prog = target;

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const k = reduce ? 1 : 1 - Math.exp(-dt * 5);
    prog += (target - prog) * k;
    yaw += (yawT - yaw) * (reduce ? 1 : 1 - Math.exp(-dt * 7));
    pitch += (pitchT - pitch) * (reduce ? 1 : 1 - Math.exp(-dt * 7));
    aboveT += ((above ? 1 : 0) - aboveT) * (reduce ? 1 : 1 - Math.exp(-dt * 3));

    const t = curveT(prog);
    posCurve.getPoint(t, camPos);
    lookCurve.getPoint(t, lookAt);
    // turn the head: rotate the look direction by yaw and pitch
    dir.subVectors(lookAt, camPos).normalize();
    dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    const side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
    dir.applyAxisAngle(side, pitch);
    lookAt.copy(camPos).add(dir.multiplyScalar(5));
    // blend towards the view from above
    camPos.lerp(abovePos, aboveT);
    lookAt.lerp(aboveLook, aboveT);
    camera.position.copy(camPos);
    camera.lookAt(lookAt);
    W.front.visible = aboveT < 0.5;
    W.roof.visible = aboveT < 0.35;
    W.ceiling.visible = aboveT < 0.35;
    W.neighbours.visible = aboveT < 0.35;

    // the sign lights up as you find the café; the door opens as you reach it
    const signOn = THREE.MathUtils.smoothstep(prog, 0.06, 0.18);
    W.signMat.emissiveIntensity = 0.12 + signOn * (night ? 1.6 : 0.9);
    const doorOpen = THREE.MathUtils.smoothstep(prog, 0.36, 0.5);
    W.door.rotation.y = doorOpen * 1.55 * W.doorDir;
    // the waiter sways a little
    W.waiter.rotation.y = -0.6 + Math.sin(now / 1400) * 0.08;

    updateChapter(prog);
    document.documentElement.classList.toggle('walked', prog > 0.03);
    renderer.render(scene, camera);
    placeSay();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  document.documentElement.classList.add('cafe-ready');
}
