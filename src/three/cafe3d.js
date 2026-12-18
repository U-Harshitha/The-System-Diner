// The café diorama: an eye-level walk through the front door, then the whole café from above.
// Drag to turn it, zoom in and out, tap the floor (or use the arrow keys) to walk your visitor around.
// Hover shows what a thing is; a click opens its menu card.
import * as THREE from 'three';
import { buildDiorama } from './diorama.js';
import { person } from './world.js';
import { C } from './palette.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export async function startCafe({ concepts, courses, pinLabels, meanings = {} }) {
  const byId = Object.fromEntries(concepts.map((c) => [c.id, c]));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isPhone = () => matchMedia('(max-width: 760px)').matches;
  const label = (id) => pinLabels[id] ?? [byId[id].kitchen, byId[id].cloud];

  await Promise.all([
    document.fonts.load('600 120px "Cormorant Garamond"'),
    document.fonts.load('italic 600 110px "Cormorant Garamond"'),
    document.fonts.load('600 52px "Inter Variable"'),
  ]).catch(() => {});

  const stage = $('#stage');
  const canvas = $('#cafe-canvas');
  const layer = $('#labels');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 400);
  const D = buildDiorama(scene);

  // light: soft sky fill, a sun for crisp shadows, warm light inside
  const hemi = new THREE.HemisphereLight('#fff7ec', '#9c8673', 1.25);
  const sun = new THREE.DirectionalLight('#fff0da', 2.6);
  sun.position.set(-6, 22, 18);
  sun.target.position.set(8, 0, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 14, bottom: -14, near: 1, far: 70 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  const warm = new THREE.PointLight('#ffd9a6', 1.6, 30, 1.2);
  warm.position.set(9, 4, 8);
  scene.add(hemi, sun, sun.target, warm);

  let night = false; // day by default; the moon button switches
  function applyTime() {
    document.documentElement.dataset.time = night ? 'night' : 'day';
    hemi.color.set(night ? '#6a78a6' : '#fff7ec');
    hemi.groundColor.set(night ? '#2b2234' : '#9c8673');
    hemi.intensity = night ? 0.5 : 1.25;
    sun.color.set(night ? '#8ea0d4' : '#fff0da');
    sun.intensity = night ? 0.45 : 2.6;
    warm.intensity = night ? 3.2 : 1.6;
    D.nightLights.forEach((l) => (l.intensity = night ? 3 : 0));
    D.pendants.forEach((m) => (m.emissiveIntensity = night ? 1.6 : 0.3));
    D.signMat.emissiveIntensity = night ? 1.6 : 0.25;
    renderer.toneMappingExposure = night ? 1.25 : 1.0;
    $('#time-btn').dataset.state = night ? 'night' : 'day';
    $('#time-btn').setAttribute('aria-label', night ? 'Switch to day' : 'Switch to night');
  }
  applyTime();
  $('#time-btn').addEventListener('click', () => { night = !night; applyTime(); });

  // ───────── you, the visitor
  const you = person({ body: C.honey, skin: C.skin[3], hair: C.navyDeep, h: 1.66 });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 40), new THREE.MeshBasicMaterial({ color: C.honey, transparent: true, opacity: 0.85 }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  you.add(ring);
  you.position.set(1.6, 0, 11.3);
  you.rotation.y = Math.PI / 2;
  you.visible = false;
  scene.add(you);
  const walkTo = new THREE.Vector3().copy(you.position);
  let walking = false;
  const keys = new Set();

  function blocked(x, z) {
    if (x < 0.45 || x > 17.6 || z < 0.5 || z > 13.55) return true;
    const r = 0.3;
    for (const o of D.obstacles) {
      if (o.box) { const [x0, z0, x1, z1] = o.box; if (x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r) return true; }
      if (o.circle) { const [cx, cz, cr] = o.circle; if (Math.hypot(x - cx, z - cz) < cr + r) return true; }
    }
    return false;
  }
  function step(dx, dz) {
    const p = you.position;
    if (!blocked(p.x + dx, p.z + dz)) { p.x += dx; p.z += dz; return true; }
    if (!blocked(p.x + dx, p.z)) { p.x += dx; return true; }
    if (!blocked(p.x, p.z + dz)) { p.z += dz; return true; }
    return false;
  }
  function animateLegs(obj, t, moving) {
    const a = moving ? Math.sin(t * 10) * 0.55 : 0;
    obj.children[0].rotation.x += (a - obj.children[0].rotation.x) * 0.3;
    obj.children[1].rotation.x += (-a - obj.children[1].rotation.x) * 0.3;
  }

  // ───────── the camera: an eye-level intro, then the orbiting diorama view
  const center = new THREE.Vector3(8.2, 0.6, 7.2);
  // a phone is tall, so it looks along the room's long side from higher up
  const home = () => (isPhone()
    ? { az: THREE.MathUtils.degToRad(68), el: THREE.MathUtils.degToRad(44), zoom: 0.74 }
    : { az: THREE.MathUtils.degToRad(42), el: THREE.MathUtils.degToRad(36), zoom: 0.88 });
  const view = { ...home(), fit: 60 };
  const AZ_MIN = THREE.MathUtils.degToRad(2), AZ_MAX = THREE.MathUtils.degToRad(88);
  const want = { ...view };
  const target = center.clone();
  const rest = center.clone(); // where the view looks when nothing else asks
  const fitPts = [[-6.5, 0, 0], [22.5, 0, 0], [-6.5, 0, 14.4], [22.5, 0, 14.4], [0, 4.6, 0], [18, 4.6, 0], [-0.3, 4.6, 14]].map((p) => new THREE.Vector3(...p));
  function orbitPose(v, tgt, out) {
    const d = v.fit * v.zoom;
    out.pos.set(tgt.x + Math.sin(v.az) * Math.cos(v.el) * d, tgt.y + Math.sin(v.el) * d, tgt.z + Math.cos(v.az) * Math.cos(v.el) * d);
    out.look.copy(tgt);
    return out;
  }
  function fitDistance() {
    // the distance at which the whole café fits the stage at the default angle
    const cam = camera.clone();
    cam.fov = 24;
    cam.updateProjectionMatrix();
    const v = { ...home(), zoom: 1 };
    const pose = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
    let lo = 10, hi = 300;
    for (let i = 0; i < 26; i++) {
      v.fit = (lo + hi) / 2;
      orbitPose(v, center, pose);
      cam.position.copy(pose.pos);
      cam.lookAt(pose.look);
      cam.updateMatrixWorld();
      const ok = fitPts.every((p) => { const q = p.clone().project(cam); return Math.abs(q.x) < 0.96 && Math.abs(q.y) < 0.9; });
      if (ok) hi = v.fit; else lo = v.fit;
    }
    return hi;
  }
  function resize() {
    const r = stage.getBoundingClientRect();
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height;
    camera.updateProjectionMatrix();
    view.fit = want.fit = fitDistance();
  }
  new ResizeObserver(resize).observe(stage);
  resize();

  // the intro: from the pavement, through the door, then up to the diorama
  const introKeys = [
    { t: 0, pos: [-10, 1.7, 11.3], look: [0, 2.6, 11.3], fov: 48 },
    { t: 1.6, pos: [-3.4, 1.66, 11.3], look: [0, 1.9, 11.3], fov: 50 },
    { t: 3.0, pos: [1.0, 1.66, 11.3], look: [8, 1.3, 9.2], fov: 52 },
  ];
  const INTRO_END = 5.4;
  let introT = reduce || sessionStorage.getItem('diner-seen-intro') ? INTRO_END : 0;
  const skip = $('#skip-intro');
  skip.addEventListener('click', () => { introT = INTRO_END; });
  function introPose(t, out) {
    const k = introKeys;
    if (t <= k[k.length - 1].t) {
      let i = 0;
      while (i < k.length - 2 && t > k[i + 1].t) i++;
      const a = k[i], b = k[i + 1];
      const u = ease(clamp((t - a.t) / (b.t - a.t), 0, 1));
      out.pos.set(...a.pos).lerp(new THREE.Vector3(...b.pos), u);
      out.look.set(...a.look).lerp(new THREE.Vector3(...b.look), u);
      out.fov = a.fov + (b.fov - a.fov) * u;
      return out;
    }
    const last = k[k.length - 1];
    const u = ease(clamp((t - last.t) / (INTRO_END - last.t), 0, 1));
    const end = orbitPose(view, target, { pos: new THREE.Vector3(), look: new THREE.Vector3() });
    out.pos.set(...last.pos).lerp(end.pos, u);
    out.look.set(...last.look).lerp(end.look, u);
    out.fov = last.fov + (24 - last.fov) * u;
    return out;
  }

  // ───────── labels: a dot on every thing, a name on hover, the cloud names in Cloud view
  const ids = [...new Set(D.clickables.map((o) => o.userData.concept))];
  const pins = {};
  for (const id of ids) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pin';
    b.dataset.id = id;
    b.setAttribute('aria-label', `${label(id)[0]}: ${label(id)[1]}`);
    b.innerHTML = `<i aria-hidden="true"></i><span class="pin-label"><b>${esc(label(id)[0])}</b><em>${esc(label(id)[1])}</em></span>`;
    layer.append(b);
    pins[id] = b;
  }
  const youTag = document.createElement('div');
  youTag.className = 'you-tag';
  youTag.textContent = 'You';
  layer.append(youTag);

  const v3 = new THREE.Vector3();
  function toScreen(p) {
    v3.copy(p).project(camera);
    const r = stage.getBoundingClientRect();
    return { x: (v3.x * 0.5 + 0.5) * r.width, y: (-v3.y * 0.5 + 0.5) * r.height, ok: v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1 };
  }
  // label sizes, measured once per view so the cloud names can be kept from overlapping
  let measured = false;
  let lastNear = null;
  const size = {};
  function placeLabels() {
    const r = stage.getBoundingClientRect();
    const cloud = stage.dataset.view === 'cloud';
    if (!measured) { for (const id of ids) { const l = pins[id].lastElementChild; size[id] = [l.offsetWidth, l.offsetHeight]; } measured = true; }
    const shown = [];
    for (const id of ids) {
      const s = toScreen(D.anchors[id]);
      const b = pins[id];
      b.style.transform = `translate(${s.x}px, ${s.y}px)`;
      const gone = !s.ok || (id === 'rush' && !D.extraCook.visible);
      b.classList.toggle('gone', gone);
      if (!gone) shown.push({ id, x: s.x, y: s.y });
    }
    // each label goes right of its dot, or left near the edge; in Cloud view, nudged up or down off its neighbours
    shown.sort((a, b) => a.y - b.y);
    const boxes = shown.map((p) => [p.x - 7, p.y - 7, p.x + 7, p.y + 7]);
    const hit = (a) => boxes.some((q) => a[0] < q[2] && a[2] > q[0] && a[1] < q[3] && a[3] > q[1]);
    for (const p of shown) {
      const [w, h] = size[p.id];
      const flip = p.x + 22 + w > r.width - 8;
      let dy = 0, tuck = false;
      if (cloud) {
        tuck = true;
        for (const t of [0, -1, 1, -2, 2]) {
          const y0 = p.y - h / 2 + t * (h + 2);
          const box = flip ? [p.x - 22 - w, y0, p.x - 14, y0 + h] : [p.x + 14, y0, p.x + 22 + w, y0 + h];
          if (!hit(box)) { dy = t * (h + 2); boxes.push(box); tuck = false; break; }
        }
      }
      const l = pins[p.id].lastElementChild;
      l.classList.toggle('tuck', tuck);
      l.classList.toggle('flip', flip);
      l.style.setProperty('--dy', `${dy}px`);
    }
    // walk up to something and its name appears, as if you'd hovered it
    let nearId = null, best = 2.4;
    if (you.visible && stage.dataset.mode === 'explore') for (const p of shown) {
      const a = D.anchors[p.id];
      const d = Math.hypot(a.x - you.position.x, a.z - you.position.z);
      if (d < best) { best = d; nearId = p.id; }
    }
    if (nearId !== lastNear) {
      if (lastNear && pins[lastNear]) pins[lastNear].classList.remove('near');
      if (nearId) pins[nearId].classList.add('near');
      lastNear = nearId;
    }
    const s = toScreen(v3.set(you.position.x, 2.3, you.position.z));
    youTag.style.transform = `translate(${s.x}px, ${s.y}px)`;
    youTag.hidden = !you.visible;
    if (openId) placeCard();
  }

  // ───────── the menu card: one page, next to the thing
  const card = $('#card');
  let openId = null;
  let lastFocus = null;
  function openCard(id, focus) {
    const c = byId[id];
    const course = courses.find((x) => x.id === c.course);
    const n = concepts.filter((x) => x.course === c.course).indexOf(c) + 1;
    openId = id;
    card.innerHTML = `
      <button type="button" class="card-close" aria-label="Close">×</button>
      <p class="card-course">${esc(course.title)} · No. ${String(n).padStart(2, '0')}</p>
      <h2 class="card-title" tabindex="-1">${esc(c.kitchen)}</h2>
      <p class="card-cloud"><span>is the</span> ${esc(c.cloud)}</p>
      <div class="card-rule" aria-hidden="true"><i></i><span>✦</span><i></i></div>
      ${meanings[id] ? `<p class="card-k">What it means</p><p class="card-p means">${esc(meanings[id])}</p>` : ''}
      <p class="card-k">In the kitchen</p><p class="card-p">${esc(c.k)}</p>
      <p class="card-k">In the cloud</p><p class="card-p">${esc(c.c)}</p>
      <p class="card-k">Where you’ll see it</p><p class="card-p small">${esc(c.seen)}</p>
      ${c.note ? `<p class="card-note">“${esc(c.note)}”</p>` : ''}`;
    card.hidden = false;
    card.classList.remove('in');
    void card.offsetWidth;
    card.classList.add('in');
    Object.values(pins).forEach((p) => p.classList.toggle('on', p.dataset.id === id));
    placeCard(true);
    if (focus) { lastFocus = document.activeElement; $('.card-title', card).focus({ preventScroll: true }); }
  }
  function closeCard() {
    if (!openId) return;
    openId = null;
    card.hidden = true;
    Object.values(pins).forEach((p) => p.classList.remove('on'));
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
    lastFocus = null;
  }
  function placeCard(first) {
    if (isPhone()) {
      card.style.transform = '';
      // the sheet covers the lower part of the screen: scroll so the thing sits in the part still showing
      if (first === true) {
        const s = toScreen(D.anchors[openId]);
        const y = stage.getBoundingClientRect().top + s.y;
        const room = innerHeight - card.offsetHeight;
        if (y > room - 40 || y < 60) window.scrollBy({ top: y - room * 0.55, behavior: reduce ? 'auto' : 'smooth' });
      }
      return;
    }
    const r = stage.getBoundingClientRect();
    const s = toScreen(D.anchors[openId]);
    const w = card.offsetWidth, h = card.offsetHeight;
    // beside the thing: to its right if there's room, otherwise to its left
    let x = s.x + 28;
    if (x + w > r.width - 16) x = s.x - 28 - w;
    x = clamp(x, 16, r.width - w - 16);
    const y = clamp(s.y - h * 0.35, 16, r.height - h - 16);
    card.style.transform = `translate(${x}px, ${y}px)`;
  }
  card.addEventListener('click', (e) => { if (e.target.closest('.card-close')) closeCard(); });

  // ───────── input: hover, click, drag to turn, zoom, walk
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function setRay(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  }
  function pickThing() {
    // skip anything hidden, or inside something hidden (an extra cook who hasn't arrived yet)
    const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    const h = ray.intersectObjects(D.clickables, true).find((x) => shown(x.object));
    if (!h) return null;
    let o = h.object;
    while (o && !o.userData.concept) o = o.parent;
    return o?.userData.concept ?? null;
  }
  let hoverId = null;
  function setHover(id) {
    if (id === hoverId) return;
    if (hoverId && pins[hoverId]) pins[hoverId].classList.remove('hover');
    hoverId = id;
    if (id && pins[id]) pins[id].classList.add('hover');
    canvas.style.cursor = id ? 'pointer' : drag ? 'grabbing' : 'grab';
  }
  let drag = null;
  let userMovedAt = 0; // the simulations leave the camera alone for a while after you move it
  const pointers = new Map();
  canvas.addEventListener('pointerdown', (e) => {
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; drag = { pinch: Math.hypot(a.x - b.x, a.y - b.y), zoom: want.zoom, moved: 99 }; return; }
    drag = { x: e.clientX, y: e.clientY, az: want.az, el: want.el, moved: 0, touch: e.pointerType !== 'mouse' };
  });
  addEventListener('pointermove', (e) => {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (drag && drag.pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      want.zoom = clamp(drag.zoom * (drag.pinch / Math.hypot(a.x - b.x, a.y - b.y)), 0.35, 1.15);
      userMovedAt = performance.now();
      return;
    }
    if (drag && !drag.pinch && pointers.has(e.pointerId)) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.moved = Math.max(drag.moved, Math.hypot(dx, dy));
      if (drag.moved > 6 && introT >= INTRO_END) {
        want.az = clamp(drag.az - dx * 0.005, AZ_MIN, AZ_MAX);
        if (!drag.touch) want.el = clamp(drag.el + dy * 0.004, THREE.MathUtils.degToRad(20), THREE.MathUtils.degToRad(68));
        canvas.style.cursor = 'grabbing';
        userMovedAt = performance.now();
      }
      return;
    }
    if (e.target === canvas && e.pointerType === 'mouse' && introT >= INTRO_END) { setRay(e); setHover(pickThing()); }
  });
  addEventListener('pointerup', (e) => {
    pointers.delete(e.pointerId);
    if (!drag) return;
    const wasClick = !drag.pinch && drag.moved < 6 && e.target === canvas;
    if (pointers.size === 0) drag = null;
    canvas.style.cursor = hoverId ? 'pointer' : 'grab';
    if (!wasClick || introT < INTRO_END) return;
    setRay(e);
    const id = pickThing();
    if (id) return openCard(id, false);
    closeCard();
    const p = new THREE.Vector3();
    if (ray.ray.intersectPlane(floor, p) && !blocked(p.x, p.z)) {
      walkTo.copy(p);
      walking = true;
      marker.position.set(p.x, 0.035, p.z);
      marker.visible = true;
    }
  });
  canvas.addEventListener('pointerleave', () => setHover(null));
  // a touch the browser takes over (to scroll the page) must not linger and turn the next drag into a pinch
  addEventListener('pointercancel', (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size === 0) drag = null;
  });
  canvas.addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return; // trackpad pinch; plain scrolling still scrolls the page
    e.preventDefault();
    want.zoom = clamp(want.zoom * (1 + e.deltaY * 0.01), 0.35, 1.15);
    userMovedAt = performance.now();
  }, { passive: false });
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.24, 32), new THREE.MeshBasicMaterial({ color: C.burgundy, transparent: true, opacity: 0.8 }));
  marker.rotation.x = -Math.PI / 2;
  marker.visible = false;
  scene.add(marker);

  layer.addEventListener('click', (e) => {
    const p = e.target.closest('.pin');
    if (p) openCard(p.dataset.id, e.detail === 0);
  });
  layer.addEventListener('pointerover', (e) => { const p = e.target.closest('.pin'); if (p) setHover(p.dataset.id); });
  layer.addEventListener('pointerout', (e) => { if (e.target.closest('.pin')) setHover(null); });

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cam]');
    if (!b) return;
    const a = b.dataset.cam;
    if (a !== 'reset' && a !== 'replay') userMovedAt = performance.now();
    else userMovedAt = 0;
    if (a === 'in') want.zoom = clamp(want.zoom * 0.8, 0.35, 1.15);
    if (a === 'out') want.zoom = clamp(want.zoom / 0.8, 0.35, 1.15);
    if (a === 'left') want.az = clamp(want.az + 0.3, AZ_MIN, AZ_MAX);
    if (a === 'right') want.az = clamp(want.az - 0.3, AZ_MIN, AZ_MAX);
    if (a === 'reset') { Object.assign(want, home()); rest.copy(center); }
    if (a === 'replay') { introT = 0; you.visible = false; you.position.set(1.6, 0, 11.3); closeCard(); stage.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' }); }
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') return closeCard();
    if (e.target.closest('input, textarea, select')) return;
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k) && stageInView()) { keys.add(k); e.preventDefault(); }
  });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  function stageInView() { const r = stage.getBoundingClientRect(); return r.bottom > 120 && r.top < innerHeight - 120; }

  // Kitchen / Cloud labels
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-view]');
    if (!b) return;
    stage.dataset.view = b.dataset.view;
    requestAnimationFrame(() => { measured = false; });
    document.querySelectorAll('button[data-view]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
  });

  // the menu below can point at things in the café
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-show]');
    if (!b) return;
    stage.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    setTimeout(() => openCard(b.dataset.show, true), reduce ? 0 : 450);
  });

  // ───────── the waiter's round
  const round = [[9.2, 8.2], [7.4, 8.9], [10.2, 7.4], [12.6, 10.2], [14.2, 8.0], [10.8, 7.3]];
  let wi = 0, wait = 0;

  // ───────── hooks for the simulations (service.js)
  let focus = null;
  let shiftPx = 0, shiftPy = 0;
  const frameFns = [];

  // ───────── frame loop
  const pose = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 24 };
  const tmp = new THREE.Vector3();
  let last = performance.now();
  function frame(now) {
    const raw = (now - last) / 1000;
    const dt = Math.min(0.05, raw);
    last = now;
    const t = now / 1000;

    // intro
    const inIntro = introT < INTRO_END;
    if (inIntro) {
      introT += Math.min(0.25, raw);
      if (introT >= INTRO_END) {
        introT = INTRO_END;
        sessionStorage.setItem('diner-seen-intro', '1');
      }
    }
    const doorOpen = inIntro ? clamp((introT - 1.0) / 1.2, 0, 1) - clamp((introT - 4.2) / 1.0, 0, 1) : clamp(1.6 - Math.hypot(you.position.x - 0.6, you.position.z - 11.3), 0, 1);
    D.door.rotation.y += (-ease(clamp(doorOpen, 0, 1)) * 1.45 - D.door.rotation.y) * 0.2;
    if (!inIntro && !you.visible) you.visible = true;
    skip.hidden = !inIntro;
    stage.classList.toggle('intro', inIntro);

    // walking: keys move relative to the view; taps walk to a point
    let mx = 0, mz = 0;
    if (keys.has('arrowup') || keys.has('w')) mz -= 1;
    if (keys.has('arrowdown') || keys.has('s')) mz += 1;
    if (keys.has('arrowleft') || keys.has('a')) mx -= 1;
    if (keys.has('arrowright') || keys.has('d')) mx += 1;
    let moving = false;
    if ((mx || mz) && !inIntro) {
      walking = false;
      marker.visible = false;
      const fwd = new THREE.Vector3(-Math.sin(view.az), 0, -Math.cos(view.az));
      const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
      const dir = fwd.multiplyScalar(-mz).add(right.multiplyScalar(mx)).normalize();
      moving = step(dir.x * 2.6 * dt, dir.z * 2.6 * dt);
      you.rotation.y = Math.atan2(dir.x, dir.z);
    } else if (walking) {
      tmp.subVectors(walkTo, you.position).setY(0);
      const d = tmp.length();
      if (d < 0.08) { walking = false; marker.visible = false; }
      else {
        tmp.normalize();
        moving = step(tmp.x * Math.min(d, 2.6 * dt), tmp.z * Math.min(d, 2.6 * dt));
        you.rotation.y = Math.atan2(tmp.x, tmp.z);
        if (!moving) { walking = false; marker.visible = false; }
      }
    }
    animateLegs(you, t, moving);
    ring.material.opacity = 0.55 + Math.sin(t * 3) * 0.25;

    // the waiter's round
    const [wx, wz] = round[wi];
    tmp.set(wx - D.waiter.position.x, 0, wz - D.waiter.position.z);
    const wd = tmp.length();
    let wMoving = false;
    if (wd < 0.05) { wait += dt; if (wait > 1.4) { wait = 0; wi = (wi + 1) % round.length; } }
    else if (!reduce) { tmp.normalize(); D.waiter.position.x += tmp.x * Math.min(wd, 1.2 * dt); D.waiter.position.z += tmp.z * Math.min(wd, 1.2 * dt); D.waiter.rotation.y = Math.atan2(tmp.x, tmp.z); wMoving = true; }
    animateLegs(D.waiter, t, wMoving);
    D.anchors.waiter.set(D.waiter.position.x, 2.5, D.waiter.position.z);
    D.alarmLed.emissiveIntensity = Math.sin(t * 2.2) > 0.7 ? 2 : 0.3;

    // camera
    const k = reduce ? 1 : 1 - Math.exp(-Math.min(raw, 0.1) * 7);
    view.az += (want.az - view.az) * k;
    view.el += (want.el - view.el) * k;
    view.zoom += (want.zoom - view.zoom) * k;
    view.fit = want.fit;
    // the view stays where you leave it; zoomed in, it keeps your visitor in shot while they walk
    if (moving && view.zoom < 0.75) {
      tmp.set(you.position.x, 0.6, you.position.z);
      rest.lerp(tmp, 1 - Math.exp(-Math.min(raw, 0.1) * 2.5));
    }
    const aim = focus ? focus.clone() : rest.clone();
    if (shiftPx || shiftPy) {
      // keep what we're looking at clear of the panel: slide the view so it sits right of centre
      const h = stage.clientHeight || 1;
      const wpp = (2 * view.fit * view.zoom * Math.tan(THREE.MathUtils.degToRad(12))) / h;
      aim.x -= Math.cos(view.az) * shiftPx * wpp;
      aim.z += Math.sin(view.az) * shiftPx * wpp;
      // and down, clear of a caption along the top: look a little further in
      const dz = (shiftPy * wpp) / Math.max(0.3, Math.sin(view.el));
      aim.x -= Math.sin(view.az) * dz;
      aim.z -= Math.cos(view.az) * dz;
    }
    target.lerp(aim, reduce ? 1 : 1 - Math.exp(-Math.min(raw, 0.1) * 4));
    if (inIntro) introPose(introT, pose);
    else { orbitPose(view, target, pose); pose.fov = 24; }
    camera.position.copy(pose.pos);
    camera.lookAt(pose.look);
    if (Math.abs(camera.fov - pose.fov) > 0.01) { camera.fov = pose.fov; camera.updateProjectionMatrix(); }

    for (const fn of frameFns) fn(Math.min(0.25, raw), t, inIntro);
    renderer.render(scene, camera);
    placeLabels();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  document.documentElement.classList.add('cafe-ready');

  return {
    scene, D, stage, layer, reduce, isPhone, byId, label, openCard, closeCard,
    toScreen: (p) => toScreen(p),
    onFrame: (fn) => frameFns.push(fn),
    get introDone() { return introT >= INTRO_END; },
    get userMovedAt() { return userMovedAt; },
    // point the camera at something (or null to let it go), optionally from a new angle
    aim(p, opts = {}) {
      focus = p ? p.clone() : null;
      if (opts.zoom != null) want.zoom = opts.zoom;
      if (opts.el != null) want.el = THREE.MathUtils.degToRad(opts.el);
      if (opts.az != null) want.az = THREE.MathUtils.degToRad(opts.az);
    },
    home() { focus = null; Object.assign(want, home()); },
    shift(px, py = 0) { shiftPx = px; shiftPy = py; },
    mark(id) { Object.values(pins).forEach((p) => p.classList.toggle('on', p.dataset.id === id)); },
  };
}
