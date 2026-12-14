// The café, modelled in code: soft clay shapes with crisp, slightly bevelled edges.
// Units are metres. The front of the café faces +z; the street is in front of it.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { C } from './palette.js';

const mats = new Map();
export function mat(color, o = {}) {
  const key = color + JSON.stringify(o);
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0, ...o }));
  return mats.get(key);
}

function shadowy(m, cast = true, receive = true) {
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

// a box with a small bevel: soft, but the edges still read crisply
export function rbox(w, h, d, color, o = {}) {
  const r = Math.min(o.r ?? 0.025, w / 2.1, h / 2.1, d / 2.1);
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, r), o.material ?? mat(color, o.mat));
  return shadowy(m, o.cast ?? true, o.receive ?? true);
}
function at(obj, x, y, z) {
  obj.position.set(x, y, z);
  return obj;
}
function cyl(rt, rb, h, color, seg = 20, o = {}) {
  return shadowy(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), o.material ?? mat(color, o.mat)), o.cast ?? true);
}
function sphere(r, color, o = {}) {
  return shadowy(new THREE.Mesh(new THREE.SphereGeometry(r, o.w ?? 18, o.h ?? 12), o.material ?? mat(color, o.mat)));
}

// a person: a capsule body, a round head, short arms. Slight facets keep them crisp.
const hitMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

export function person({ body = C.navy, skin = C.skin[0], hair = C.navyDeep, h = 1.68, seated = false, apron, hat, tray } = {}) {
  const g = new THREE.Group();
  const k = h / 1.68;
  const legH = seated ? 0 : 0.78 * k;
  if (!seated) {
    for (const x of [-0.09, 0.09]) g.add(at(shadowy(new THREE.Mesh(new THREE.CapsuleGeometry(0.075 * k, legH - 0.15 * k, 3, 8), mat(C.navyDeep))), x * k, legH / 2, 0));
  }
  const torsoH = 0.52 * k;
  const torso = shadowy(new THREE.Mesh(new THREE.CapsuleGeometry(0.19 * k, torsoH - 0.2 * k, 4, 12), mat(body)));
  torso.position.y = legH + torsoH / 2 + (seated ? 0.45 : 0);
  torso.scale.z = 0.78;
  g.add(torso);
  if (apron) {
    const a = rbox(0.3 * k, torsoH * 0.95, 0.02, apron, { r: 0.008 });
    a.position.set(0, torso.position.y - 0.04, 0.15 * k);
    g.add(a);
  }
  const arms = [];
  for (const s of [-1, 1]) {
    const arm = shadowy(new THREE.Mesh(new THREE.CapsuleGeometry(0.055 * k, 0.36 * k, 3, 8), mat(body)));
    arms.push(arm);
    arm.position.set(s * 0.24 * k, torso.position.y - 0.02, 0);
    arm.rotation.z = s * 0.12;
    if (tray && s === 1) { arm.rotation.x = -1.3; arm.position.z = 0.14; arm.position.y += 0.08; }
    g.add(arm);
  }
  const headY = torso.position.y + torsoH / 2 + 0.2 * k;
  g.add(at(sphere(0.135 * k, skin, { w: 16, h: 12 }), 0, headY, 0));
  const hairCap = sphere(0.142 * k, hair, { w: 16, h: 8 });
  hairCap.geometry = new THREE.SphereGeometry(0.142 * k, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
  hairCap.position.set(0, headY + 0.005, -0.025);
  hairCap.rotation.x = -0.75;
  g.add(hairCap);
  if (hat) {
    g.add(at(cyl(0.12 * k, 0.12 * k, 0.2 * k, hat, 16), 0, headY + 0.2 * k, 0));
  }
  if (tray) {
    const t = at(cyl(0.2, 0.2, 0.02, C.steel, 24), 0.26, torso.position.y + 0.14, 0.36);
    g.add(t);
    g.add(at(cyl(0.05, 0.04, 0.09, C.paper, 12), 0.3, torso.position.y + 0.2, 0.36));
  }
  g.userData.headY = headY;
  g.userData.arms = arms;
  // an invisible, slightly wider shape so a person is easy to tap
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.36 * k, 0.36 * k, headY + 0.3 * k, 10), hitMat);
  hit.position.y = (headY + 0.3 * k) / 2;
  hit.userData.hit = true;
  g.add(hit);
  return g;
}

// a canvas texture for painted signs and boards
export function textTexture(lines, { w = 1024, h = 256, bg = C.navy, fg = C.honeyLight, font = '600 120px "Cormorant Garamond"', sub } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = bg;
  x.fillRect(0, 0, w, h);
  x.fillStyle = fg;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = font;
  x.fillText(lines, w / 2, sub ? h * 0.44 : h / 2);
  if (sub) {
    x.font = '500 34px "Inter Variable", system-ui, sans-serif';
    x.globalAlpha = 0.85;
    x.fillText(sub, w / 2, h * 0.8);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function checkerTexture(a, b, n = 8) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d');
  const s = 512 / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    x.fillStyle = (i + j) % 2 ? a : b;
    x.fillRect(i * s, j * s, s, s);
  }
  x.strokeStyle = 'rgba(0,0,0,0.06)';
  for (let i = 0; i <= n; i++) { x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s, 512); x.stroke(); x.beginPath(); x.moveTo(0, i * s); x.lineTo(512, i * s); x.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ───────── the world ─────────
export function buildWorld(scene) {
  const W = { clickables: [], night: [], day: [] };
  const tag = (obj, concept, anchorY) => {
    obj.userData.concept = concept;
    obj.userData.anchorY = anchorY;
    W.clickables.push(obj);
    return obj;
  };

  const X0 = -7, X1 = 7, ZB = -11, HT = 4.2;

  // ground: road, kerb and pavement
  const road = shadowy(new THREE.Mesh(new THREE.PlaneGeometry(80, 14), mat(C.asphalt, { roughness: 0.95 })), false, true);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, -0.02, 10.5);
  scene.add(road);
  for (let i = -6; i <= 6; i++) scene.add(at(rbox(1.6, 0.012, 0.18, C.cream, { cast: false, r: 0.004 }), i * 3.4, 0, 10.5));
  scene.add(at(rbox(80, 0.16, 0.3, C.creamDeep, { r: 0.02 }), 0, 0.06, 3.55));
  const pave = shadowy(new THREE.Mesh(new THREE.PlaneGeometry(80, 3.4), mat(C.pavement, { roughness: 0.9 })), false, true);
  pave.rotation.x = -Math.PI / 2;
  pave.position.set(0, 0.12, 1.7);
  scene.add(pave);
  tag(road, 'network', 0.4);

  // neighbours: simple blocks either side so the café sits in a street
  W.neighbours = new THREE.Group();
  scene.add(W.neighbours);
  const nb = (x, w, h, color) => W.neighbours.add(at(rbox(w, h, 10, color, { r: 0.04 }), x, h / 2, -5));
  nb(-11.5, 8.6, 6.2, C.rose);
  nb(11.6, 8.8, 5.4, C.creamDeep);
  for (const x of [-13.5, -9.5, 9.6, 13.6]) for (const y of [1.6, 3.8]) if (!(Math.abs(x) < 11 && y < 2)) W.neighbours.add(at(rbox(1.3, 1.4, 0.06, C.navySoft, { r: 0.01 }), x, y, 0.02));

  // interior floor, walls and roof
  const floorTex = checkerTexture(C.cream, C.rose, 10);
  floorTex.repeat.set(1.4, 1.1);
  const floor = shadowy(new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, -ZB), mat('#ffffff', { map: floorTex, roughness: 0.6 })), false, true);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.125, ZB / 2);
  scene.add(floor);
  const wallMat = mat(C.cream);
  const back = at(rbox(X1 - X0, HT, 0.25, C.cream, { material: wallMat }), 0, HT / 2, ZB);
  const left = at(rbox(0.25, HT, -ZB, C.cream, { material: wallMat }), X0, HT / 2, ZB / 2);
  const right = at(rbox(0.25, HT, -ZB, C.cream, { material: wallMat }), X1, HT / 2, ZB / 2);
  scene.add(back, left, right);
  // rose wainscot inside
  scene.add(at(rbox(X1 - X0 - 0.3, 1.1, 0.05, C.rose, { r: 0.01 }), 0, 0.68, ZB + 0.15));
  scene.add(at(rbox(0.05, 1.1, -ZB - 0.4, C.rose, { r: 0.01 }), X0 + 0.15, 0.68, ZB / 2));
  scene.add(at(rbox(0.05, 1.1, -ZB - 0.4, C.rose, { r: 0.01 }), X1 - 0.15, 0.68, ZB / 2));
  W.ceiling = at(rbox(X1 - X0 - 0.3, 0.05, -ZB - 0.3, C.cream, { r: 0.01, cast: false, mat: { emissive: C.cream, emissiveIntensity: 0.35 } }), 0, HT - 0.03, ZB / 2 - 0.1);
  scene.add(W.ceiling);
  W.roof = at(rbox(X1 - X0 + 0.6, 0.3, -ZB + 0.6, C.burgundyDeep, { r: 0.04 }), 0, HT + 0.15, ZB / 2);
  scene.add(W.roof);

  // ── the shopfront (one group, hidden in the view from above)
  const front = new THREE.Group();
  W.front = front;
  scene.add(front);
  const sf = (w, h, x, y, color = C.burgundy) => front.add(at(rbox(w, h, 0.28, color, { r: 0.03 }), x, y, 0));
  // upper cream wall, burgundy shopfront below
  sf(X1 - X0, HT - 3.25, 0, 3.25 + (HT - 3.25) / 2, C.cream);
  sf(1.5, 3.25, -6.25, 1.625);
  sf(1.5, 3.25, 6.25, 1.625);
  sf(0.95, 3.25, -1.125, 1.625);
  sf(0.95, 3.25, 1.125, 1.625);
  sf(1.3, 0.85, 0, 2.825); // above the door
  for (const s of [-1, 1]) {
    sf(3.9, 0.85, s * 3.55, 0.425); // stall riser under the window
    sf(3.9, 0.14, s * 3.55, 3.18); // head rail
    front.add(at(rbox(0.08, 2.3, 0.1, C.burgundyDeep, { r: 0.01 }), s * 3.55, 2.0, 0.05)); // glazing bar
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 2.3), new THREE.MeshPhysicalMaterial({ color: C.glass, transparent: true, opacity: 0.18, roughness: 0.1, metalness: 0 }));
    glass.position.set(s * 3.55, 1.99, 0.02);
    front.add(glass);
    // gold lettering on the glass
    const lt = textTexture(s < 0 ? 'Dosa · Coffee' : 'Desserts · Chai', { w: 1024, h: 160, bg: 'rgba(0,0,0,0)', fg: C.honeyLight, font: 'italic 500 92px "Cormorant Garamond"' });
    const letter = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.4), new THREE.MeshBasicMaterial({ map: lt, transparent: true }));
    letter.position.set(s * 3.55, 2.55, 0.03);
    front.add(letter);
    // awning: cream and burgundy stripes, tipped forward
    const aw = new THREE.Group();
    for (let i = 0; i < 9; i++) aw.add(at(rbox(0.44, 0.03, 1.15, i % 2 ? C.cream : C.burgundy, { r: 0.008 }), -1.95 + 0.22 + i * 0.44, 0, 0.55));
    for (let i = 0; i < 9; i++) aw.add(at(rbox(0.44, 0.22, 0.03, i % 2 ? C.cream : C.burgundy, { r: 0.008 }), -1.95 + 0.22 + i * 0.44, -0.1, 1.12));
    aw.position.set(s * 3.55, 3.36, 0.1);
    aw.rotation.x = 0.32;
    front.add(aw);
  }
  // planters with dusty rose flowers
  for (const x of [-1.95, 1.95]) {
    front.add(at(rbox(0.7, 0.5, 0.45, C.navy, { r: 0.04 }), x, 0.37, 0.55));
    for (let i = 0; i < 7; i++) front.add(at(sphere(0.1 + Math.random() * 0.05, i % 3 ? C.rose : C.leaf), x - 0.25 + (i % 4) * 0.17, 0.68 + (i % 2) * 0.06, 0.5 + (i > 3 ? 0.1 : -0.05)));
  }

  // the sign above the door: lights up as you approach (DNS)
  const signTex = textTexture('The System Diner', { sub: 'EST. 2026  ·  OPEN ALL HOURS' });
  const signMat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: signTex, emissive: '#ffffff', emissiveMap: signTex, emissiveIntensity: 0.15, roughness: 0.6 });
  const sign = new THREE.Group();
  const board = new THREE.Mesh(new RoundedBoxGeometry(3.8, 0.78, 0.1, 2, 0.03), [mat(C.navyDeep), mat(C.navyDeep), mat(C.navyDeep), mat(C.navyDeep), signMat, mat(C.navyDeep)]);
  shadowy(board);
  sign.add(board);
  sign.add(at(rbox(3.95, 0.9, 0.06, C.honey, { r: 0.02, mat: { metalness: 0.4, roughness: 0.4 } }), 0, 0, -0.04));
  sign.position.set(0, 3.72, 0.22);
  front.add(tag(sign, 'sign', 4.3));
  W.signMat = signMat;

  // the door: hinged on its left, opens inward
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-0.65, 0, 0);
  const door = new THREE.Group();
  door.add(at(rbox(1.28, 2.38, 0.07, C.burgundyDeep, { r: 0.02 }), 0.64, 1.31, 0));
  const dglass = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.1), new THREE.MeshPhysicalMaterial({ color: C.glass, transparent: true, opacity: 0.35, roughness: 0.1 }));
  dglass.position.set(0.64, 1.75, 0.04);
  door.add(dglass);
  door.add(at(rbox(0.05, 0.3, 0.05, C.honey, { mat: { metalness: 0.6, roughness: 0.3 } }), 1.12, 1.2, 0.08));
  const openSign = textTexture('Open', { w: 256, h: 128, bg: C.cream, fg: C.burgundy, font: 'italic 600 84px "Cormorant Garamond"' });
  const os = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.18), new THREE.MeshBasicMaterial({ map: openSign }));
  os.position.set(0.64, 1.75, 0.05);
  door.add(os);
  doorPivot.add(door);
  front.add(tag(doorPivot, 'door', 2.7));
  W.doorDir = -1; // opens out onto the street
  W.door = doorPivot;
  front.add(at(rbox(1.5, 0.06, 0.5, C.navy, { r: 0.01 }), 0, 0.15, 0.4)); // doormat

  // the sandwich board on the pavement: the menu (API contract)
  const sb = new THREE.Group();
  const menuTex = textTexture('Today', { w: 512, h: 640, bg: C.navy, fg: C.cream, font: 'italic 600 110px "Cormorant Garamond"' });
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.95, 0.04, 2, 0.015), [mat(C.wood), mat(C.wood), mat(C.wood), mat(C.wood), new THREE.MeshStandardMaterial({ map: menuTex, roughness: 0.9 }), mat(C.wood)]);
    shadowy(p);
    p.position.set(0, 0.62, s * 0.16);
    p.rotation.x = s * -0.17;
    if (s < 0) p.rotation.y = Math.PI;
    sb.add(p);
  }
  sb.position.set(2.9, 0.12, 2.3);
  sb.rotation.y = -0.4;
  scene.add(tag(sb, 'menu', 1.4));

  // street lamp
  const lamp = new THREE.Group();
  lamp.add(at(cyl(0.06, 0.09, 4.2, C.navy, 12), 0, 2.1, 0));
  lamp.add(at(cyl(0.18, 0.26, 0.36, C.navy, 12), 0, 4.3, 0));
  const bulbMat = new THREE.MeshStandardMaterial({ color: C.honeyLight, emissive: C.honeyLight, emissiveIntensity: 0.1 });
  lamp.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), bulbMat), 0, 4.08, 0));
  lamp.position.set(-8.2, 0.12, 3.0);
  scene.add(lamp);
  W.lampBulb = bulbMat;
  const lampLight = new THREE.PointLight(C.honeyLight, 0, 12, 1.6);
  lampLight.position.set(-8.2, 3.9, 3.0);
  scene.add(lampLight);
  W.lampLight = lampLight;

  // ── inside
  // bouncer just inside the door, to the left
  const bouncer = person({ body: C.navyDeep, skin: C.skin[2], h: 1.86 });
  bouncer.position.set(-1.55, 0.12, -1.15);
  bouncer.rotation.y = 0.55;
  scene.add(tag(bouncer, 'bouncer', 2.25));
  // velvet rope posts
  for (const x of [-0.95, -0.95]) scene.add(at(cyl(0.04, 0.04, 0.95, C.honey, 12, { mat: { metalness: 0.5, roughness: 0.35 } }), x, 0.6, -0.6));

  // host stand with the host
  const host = new THREE.Group();
  host.add(at(rbox(0.75, 1.15, 0.5, C.wood, { r: 0.03 }), 0, 0.575, 0));
  host.add(at(rbox(0.85, 0.05, 0.6, C.burgundy, { r: 0.015 }), 0, 1.17, 0));
  host.add(at(rbox(0.34, 0.02, 0.26, C.paper, { r: 0.005 }), 0.05, 1.205, 0.02));
  const lampShade = at(cyl(0.06, 0.13, 0.14, C.honey, 16, { mat: { emissive: C.honey, emissiveIntensity: 0.3 } }), -0.25, 1.48, -0.1);
  host.add(at(cyl(0.012, 0.012, 0.28, C.navy, 8), -0.25, 1.33, -0.1), lampShade);
  const hostP = person({ body: C.burgundy, skin: C.skin[0], hair: C.woodDark, h: 1.64 });
  hostP.position.set(0, 0, -0.55);
  host.add(hostP);
  host.position.set(1.7, 0.12, -2.7);
  host.rotation.y = -0.35;
  scene.add(tag(host, 'host', 2.2));

  // tables, chairs and guests
  const guests = [C.rose, C.navySoft, C.honey, C.roseDeep, C.burgundy];
  const table = (x, z, seats) => {
    const g = new THREE.Group();
    g.add(at(cyl(0.05, 0.05, 0.72, C.navy, 10), 0, 0.36, 0));
    g.add(at(cyl(0.28, 0.32, 0.04, C.navy, 18), 0, 0.02, 0));
    g.add(at(cyl(0.48, 0.48, 0.045, C.marble, 28, { mat: { roughness: 0.35 } }), 0, 0.74, 0));
    g.add(at(cyl(0.05, 0.04, 0.08, C.paper, 12), 0.12, 0.8, 0.05));
    seats.forEach(([a, guest], i) => {
      const ch = new THREE.Group();
      ch.add(at(rbox(0.42, 0.06, 0.42, C.burgundy, { r: 0.02 }), 0, 0.46, 0));
      ch.add(at(rbox(0.42, 0.5, 0.05, C.burgundy, { r: 0.02 }), 0, 0.72, -0.19));
      for (const [lx, lz] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) ch.add(at(cyl(0.018, 0.018, 0.44, C.navy, 6), lx, 0.22, lz));
      if (guest) {
        const p = person({ body: guests[i % guests.length], skin: C.skin[(i + Math.round(x)) % 5], hair: [C.navyDeep, C.woodDark, C.burgundyDeep][i % 3], seated: true, h: 1.6 });
        ch.add(p);
      }
      ch.position.set(Math.sin(a) * 0.78, 0, Math.cos(a) * 0.78);
      ch.rotation.y = a + Math.PI;
      g.add(ch);
    });
    g.position.set(x, 0.12, z);
    return g;
  };
  const tables = new THREE.Group();
  tables.add(table(-4.4, -3.2, [[0, true], [Math.PI, true]]));
  tables.add(table(-4.6, -6.2, [[Math.PI / 2, true], [-Math.PI / 2, false]]));
  tables.add(table(4.3, -4.6, [[0, true], [Math.PI, false]]));
  tables.add(table(1.2, -5.6, [[Math.PI / 2, true], [-Math.PI / 2, true]]));
  scene.add(tag(tables, 'customer', 1.9));
  W.yourTable = new THREE.Vector3(-1.6, 0.12, -4.4);
  scene.add(table(-1.6, -4.4, [[0, false]]));

  // waiter with a tray
  const waiter = person({ body: C.cream, skin: C.skin[1], hair: C.navyDeep, apron: C.burgundy, tray: true });
  waiter.position.set(1.0, 0.12, -4.6);
  waiter.rotation.y = -0.6;
  scene.add(tag(waiter, 'waiter', 2.15));
  W.waiter = waiter;

  // the pass and the kitchen line at the back (sketched; the full kitchen comes later)
  const pass = new THREE.Group();
  pass.add(at(rbox(8.4, 1.05, 0.7, C.navy, { r: 0.03 }), 0, 0.525, 0));
  pass.add(at(rbox(8.6, 0.06, 0.85, C.steel, { r: 0.015, mat: { metalness: 0.5, roughness: 0.35 } }), 0, 1.08, 0));
  for (let i = 0; i < 4; i++) {
    const shade = at(cyl(0.12, 0.26, 0.22, C.honey, 20, { mat: { emissive: C.honey, emissiveIntensity: 0.25 } }), -3 + i * 2, 2.2, 0);
    pass.add(shade, at(cyl(0.008, 0.008, 1.9, C.navy, 6), -3 + i * 2, 3.25, 0));
    pass.add(at(cyl(0.2, 0.2, 0.02, C.paper, 24), -3 + i * 2 + 0.4, 1.12, 0.05));
  }
  pass.position.set(0, 0.12, -8.2);
  scene.add(tag(pass, 'pass', 2.6));

  // ticket rail above the pass
  const rail = new THREE.Group();
  rail.add(at(rbox(7.6, 0.04, 0.04, C.steel, { r: 0.01 }), 0, 0, 0));
  for (let i = 0; i < 9; i++) rail.add(at(rbox(0.16, 0.24, 0.01, C.paper, { r: 0.004 }), -3.4 + i * 0.5 + Math.random() * 0.15, -0.14, 0.03));
  rail.position.set(0, 1.85, -7.9);
  scene.add(tag(rail, 'rail', 2.2));

  // shelves and the pantry behind
  const pantry = new THREE.Group();
  for (let i = 0; i < 3; i++) pantry.add(at(rbox(3.2, 0.05, 0.4, C.wood, { r: 0.01 }), 0, 1.6 + i * 0.55, 0));
  for (let i = 0; i < 3; i++) for (let j = 0; j < 9; j++) pantry.add(at(cyl(0.08, 0.08, 0.26, [C.honey, C.rose, C.cream, C.burgundy][(i + j) % 4], 12), -1.4 + j * 0.35, 1.76 + i * 0.55, 0));
  pantry.position.set(-4.2, 0.12, -10.6);
  scene.add(tag(pantry, 'pantry', 3.4));

  // cooks behind the pass
  const cooks = new THREE.Group();
  [-2.4, 0.2, 2.6].forEach((x, i) => {
    const c = person({ body: C.paper, skin: C.skin[(i * 2) % 5], hair: C.navyDeep, apron: C.navy, hat: C.paper });
    c.position.set(x, 0.12, -9.4);
    cooks.add(c);
  });
  scene.add(tag(cooks, 'stations', 2.3));

  // pendant lamps over the tables (glow at night)
  const pendants = [];
  for (const [x, z] of [[-4.4, -3.2], [-4.6, -6.2], [4.3, -4.6], [1.2, -5.6], [-1.6, -4.4]]) {
    const shadeM = new THREE.MeshStandardMaterial({ color: C.honey, emissive: C.honeyLight, emissiveIntensity: 0.2, roughness: 0.6, side: THREE.DoubleSide });
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.3, 0.26, 24, 1, true), shadeM);
    sh.position.set(x, 2.55, z);
    scene.add(sh, at(cyl(0.006, 0.006, 1.5, C.navy, 6), x, 3.4, z));
    pendants.push(shadeM);
    const L = new THREE.PointLight(C.honeyLight, 0, 6, 1.8);
    L.position.set(x, 2.35, z);
    scene.add(L);
    W.night.push(L);
  }
  W.pendants = pendants;

  // a framed picture and a clock inside
  scene.add(at(rbox(1.3, 0.9, 0.05, C.honey, { r: 0.01 }), 4.4, 2.6, ZB + 0.16));
  scene.add(at(rbox(1.15, 0.75, 0.06, C.navySoft, { r: 0.01 }), 4.4, 2.6, ZB + 0.17));

  return W;
}
