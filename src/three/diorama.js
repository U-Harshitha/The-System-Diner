// The café as a 3D diorama: the same layout as the first design (kitchen along the back wall,
// the door in the left wall, dining room in front, a delivery lane on the right), built in code.
// Units are metres; y is up. The room spans x 0..18 and z 0..14; the back wall is at z = 0.
import * as THREE from 'three';
import { mat, rbox, person, textTexture, checkerTexture } from './world.js';
import { C } from './palette.js';

const H = 4.4; // wall height

function at(o, x, y, z) { o.position.set(x, y, z); return o; }
function cyl(rt, rb, h, color, seg = 20, o = {}) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), o.material ?? mat(color, o.mat));
  m.castShadow = o.cast ?? true;
  m.receiveShadow = true;
  return m;
}
function plane(w, d, material) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  m.rotation.x = -Math.PI / 2;
  m.receiveShadow = true;
  return m;
}
function textPlane(text, w, h, opts) {
  const t = textTexture(text, opts);
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.8 }));
}

export function buildDiorama(scene) {
  const D = { clickables: [], anchors: {}, obstacles: [], tickets: [], pendants: [], nightLights: [] };
  const tag = (obj, id, anchor) => {
    obj.userData.concept = id;
    D.clickables.push(obj);
    D.anchors[id] = new THREE.Vector3(...anchor);
    return obj;
  };

  // ── plinth and ground
  scene.add(at(rbox(29.2, 0.5, 15.4, C.creamDeep, { r: 0.08 }), 8, -0.26, 7));
  scene.add(at(rbox(29.4, 0.14, 15.6, C.navy, { r: 0.05 }), 8, -0.5, 7));
  // the street on the left (the way in) and the delivery lane on the right
  const pave = mat(C.pavement, { roughness: 0.95 });
  scene.add(at(plane(6.4, 15, pave), -3.4, 0.005, 7));
  scene.add(at(plane(4.4, 15, pave), 20.3, 0.005, 7));
  const street = new THREE.Group();
  street.add(at(plane(2.2, 15, mat(C.asphalt, { roughness: 1 })), -5.5, 0.012, 7));
  for (let z = 0.6; z < 14; z += 2.2) street.add(at(plane(0.12, 1.1, mat(C.cream)), -5.5, 0.02, z));
  street.add(at(rbox(0.18, 0.12, 15, C.cream, { r: 0.02 }), -4.35, 0.06, 7));
  scene.add(tag(street, 'network', [-5.2, 0.6, 3.2]));

  // ── floors: tiled kitchen, rose and cream checkerboard dining room
  const ktex = checkerTexture(C.cream, '#efe3d0', 12);
  ktex.repeat.set(1.5, 0.55);
  scene.add(at(plane(18, 6.6, mat('#ffffff', { map: ktex, roughness: 0.7 })), 9, 0.02, 3.3));
  const dtex = checkerTexture(C.cream, C.rose, 8);
  dtex.repeat.set(2.25, 0.925);
  scene.add(at(plane(18, 7.4, mat('#ffffff', { map: dtex, roughness: 0.65 })), 9, 0.02, 10.3));
  scene.add(at(rbox(18, 0.04, 0.16, C.burgundy, { r: 0.01, cast: false }), 9, 0.04, 6.6));

  // ── walls: back (kitchen) and left (with window and door)
  const wallMat = mat(C.cream);
  const outMat = mat(C.burgundy);
  const wall = (w, h, d, x, y, z) => scene.add(at(rbox(w, h, d, C.cream, { material: wallMat, r: 0.03 }), x, y, z));
  wall(18.3, H, 0.3, 8.85, H / 2, -0.15);
  // left wall pieces (x from -0.3 to 0)
  const L = (z0, z1, y0, y1) => wall(0.3, y1 - y0, z1 - z0, -0.15, (y0 + y1) / 2, (z0 + z1) / 2);
  L(0, 4.2, 0, H); L(4.2, 8.6, 0, 1.3); L(4.2, 8.6, 3.3, H); L(8.6, 10.2, 0, H); L(10.2, 12.4, 2.6, H); L(12.4, 14, 0, H);
  // rose dado inside
  scene.add(at(rbox(18, 1.15, 0.04, C.rose, { r: 0.01 }), 9, 0.6, 0.02));
  for (const [z0, z1] of [[0, 4.2], [4.2, 8.6], [8.6, 10.2], [12.4, 14]]) scene.add(at(rbox(0.04, 1.15, z1 - z0, C.rose, { r: 0.01 }), 0.02, 0.6, (z0 + z1) / 2));
  scene.add(at(rbox(18, 0.08, 0.05, C.burgundy, { r: 0.01 }), 9, 1.2, 0.03));
  // window glass
  const glass = new THREE.MeshPhysicalMaterial({ color: C.glass, transparent: true, opacity: 0.25, roughness: 0.05 });
  const win = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.0), glass);
  win.rotation.y = Math.PI / 2;
  scene.add(at(win, -0.15, 2.3, 6.4));
  scene.add(at(rbox(0.34, 0.08, 4.4, C.burgundy, { r: 0.01 }), -0.15, 1.32, 6.4));
  scene.add(at(rbox(0.1, 2.0, 0.08, C.burgundy, { r: 0.01 }), -0.15, 2.3, 6.4));

  // ── the shopfront outside the left wall (seen during the walk-in)
  const out = new THREE.Group();
  for (const [z0, z1, y0, y1] of [[0, 4.2, 0, 3.1], [4.2, 8.6, 0, 1.3], [8.6, 10.2, 0, 3.1], [12.4, 14, 0, 3.1]]) out.add(at(rbox(0.06, y1 - y0, z1 - z0, C.burgundy, { material: outMat, r: 0.01 }), -0.33, (y0 + y1) / 2, (z0 + z1) / 2));
  out.add(at(rbox(0.08, 0.14, 14, C.burgundyDeep, { r: 0.02 }), -0.35, 3.15, 7));
  // awning over the window
  for (let i = 0; i < 10; i++) {
    const s = rbox(1.1, 0.03, 0.44, i % 2 ? C.cream : C.burgundy, { r: 0.008 });
    s.position.set(-0.85, 3.45, 4.4 + 0.22 + i * 0.44);
    s.rotation.z = 0.35;
    out.add(s);
  }
  // planters by the door
  for (const z of [9.7, 12.9]) {
    out.add(at(rbox(0.45, 0.5, 0.7, C.navy, { r: 0.04 }), -0.65, 0.25, z));
    for (let i = 0; i < 6; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), mat(i % 3 ? C.rose : C.leaf));
      b.castShadow = true;
      out.add(at(b, -0.65 + (i % 2 ? 0.1 : -0.1), 0.58 + (i % 2) * 0.05, z - 0.25 + (i % 3) * 0.25));
    }
  }
  scene.add(out);
  D.outside = out;

  // the sign: on the street side above the door, and a twin inside so the diorama view can read it
  const signOut = new THREE.Group();
  const sTex = textTexture('The System Diner', { sub: 'EST. 2026  ·  OPEN ALL HOURS' });
  D.signMat = new THREE.MeshStandardMaterial({ map: sTex, emissive: '#ffffff', emissiveMap: sTex, emissiveIntensity: 0.25, roughness: 0.6 });
  const sb = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.85), D.signMat);
  signOut.add(sb, at(rbox(0.06, 0.95, 3.55, C.honey, { r: 0.02, mat: { metalness: 0.4, roughness: 0.4 } }), 0.04, 0, 0));
  sb.rotation.y = -Math.PI / 2;
  sb.position.x = -0.01;
  signOut.position.set(-0.42, 3.6, 11.3);
  scene.add(signOut);
  const signIn = new THREE.Group();
  const si = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), D.signMat);
  si.rotation.y = Math.PI / 2;
  signIn.add(si, at(rbox(0.05, 0.9, 3.35, C.honey, { r: 0.02, mat: { metalness: 0.4, roughness: 0.4 } }), -0.03, 0, 0));
  signIn.position.set(0.05, 3.45, 11.3);
  scene.add(tag(signIn, 'sign', [0.1, 4.2, 11.3]));
  tag(signOut, 'sign', [0.1, 4.2, 11.3]);

  // the menu board on the pavement
  const mb = new THREE.Group();
  const menuTex = textTexture('Today', { w: 512, h: 640, bg: C.navy, fg: C.cream, font: 'italic 600 110px "Cormorant Garamond"' });
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.95, 0.62), [new THREE.MeshStandardMaterial({ map: menuTex }), new THREE.MeshStandardMaterial({ map: menuTex }), mat(C.wood), mat(C.wood), mat(C.wood), mat(C.wood)]);
    p.castShadow = true;
    p.position.set(s * 0.16, 0.5, 0);
    p.rotation.z = s * 0.17;
    mb.add(p);
  }
  mb.position.set(-1.7, 0, 8.6);
  scene.add(tag(mb, 'menu', [-1.7, 1.5, 8.6]));

  // the door: hinged at z = 12.4, swings into the room
  const door = new THREE.Group();
  door.add(at(rbox(0.07, 2.5, 2.16, C.burgundyDeep, { r: 0.02 }), 0, 1.25, -1.1));
  const dg = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.0), glass);
  dg.rotation.y = Math.PI / 2;
  door.add(at(dg, 0.04, 1.75, -1.1));
  door.add(at(rbox(0.06, 0.32, 0.05, C.honey, { mat: { metalness: 0.6, roughness: 0.3 } }), -0.07, 1.2, -1.9));
  door.add(at(rbox(0.06, 0.32, 0.05, C.honey, { mat: { metalness: 0.6, roughness: 0.3 } }), 0.07, 1.2, -1.9));
  door.position.set(-0.15, 0, 12.4);
  scene.add(tag(door, 'door', [0.2, 3.0, 11.3]));
  D.door = door;
  scene.add(at(rbox(1.2, 0.03, 2.0, C.navy, { r: 0.01, cast: false }), 0.8, 0.03, 11.3));

  // ── kitchen
  // pantry shelves and fridge (database)
  const pantry = new THREE.Group();
  pantry.add(at(rbox(1.2, 3.4, 2.6, C.wood, { r: 0.03 }), 0.6, 1.7, 1.65));
  for (let i = 0; i < 4; i++) {
    pantry.add(at(rbox(0.06, 0.04, 2.5, C.woodDark, { r: 0.01 }), 1.22, 0.75 + i * 0.75, 1.65));
    for (let j = 0; j < 5; j++) pantry.add(at(cyl(0.13, 0.13, 0.42, [C.honey, C.rose, C.burgundy, C.cream, C.navySoft][(i + j) % 5], 14), 1.0, 0.98 + i * 0.75, 0.65 + j * 0.5));
  }
  pantry.add(at(rbox(1.3, 2.7, 1.8, '#e9e4dc', { r: 0.06 }), 0.65, 1.35, 4.15));
  pantry.add(at(rbox(0.05, 0.9, 0.05, C.steel, {}), 1.33, 1.8, 4.85));
  scene.add(tag(pantry, 'pantry', [0.7, 3.9, 2.6]));
  D.obstacles.push({ box: [0, 0, 1.4, 5.1] });

  // breaker box (circuit breaker)
  const brk = new THREE.Group();
  brk.add(at(rbox(0.6, 0.8, 0.14, C.steel, { r: 0.02 }), 0, 0, 0));
  brk.add(at(rbox(0.12, 0.26, 0.06, C.burgundy, { r: 0.01 }), -0.12, 0.05, 0.08));
  D.breakerLever = at(rbox(0.12, 0.26, 0.06, C.navy, { r: 0.01 }), 0.12, 0.05, 0.08);
  brk.add(D.breakerLever);
  brk.position.set(1.95, 2.0, 0.08);
  scene.add(tag(brk, 'breaker', [1.95, 2.8, 0.2]));

  // smoke alarm (alerts)
  const alarm = new THREE.Group();
  const disc = cyl(0.2, 0.22, 0.07, C.paper, 24);
  disc.rotation.x = Math.PI / 2;
  alarm.add(disc);
  D.alarmLed = new THREE.MeshStandardMaterial({ color: '#d23b2b', emissive: '#ff3a2a', emissiveIntensity: 1 });
  alarm.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), D.alarmLed), 0.06, 0, 0.05));
  alarm.position.set(11.7, 3.9, 0.06);
  scene.add(tag(alarm, 'alarm', [11.7, 4.5, 0.2]));

  // walk-in freezer (cold storage)
  const frz = new THREE.Group();
  frz.add(at(rbox(2.2, 3.0, 0.1, '#c6d6da', { r: 0.03 }), 0, 1.5, 0));
  frz.add(at(rbox(1.9, 2.7, 0.04, '#d9e5e8', { r: 0.02 }), 0, 1.5, 0.06));
  frz.add(at(rbox(0.08, 0.8, 0.08, C.steel, {}), -0.7, 1.4, 0.12));
  frz.add(at(textPlane('−18°', 0.6, 0.2, { w: 256, h: 96, bg: 'rgba(0,0,0,0)', fg: C.navy, font: '600 64px "Inter Variable"' }), 0.2, 2.5, 0.09));
  frz.position.set(16.3, 0, 0.06);
  scene.add(tag(frz, 'freezer', [16.3, 3.6, 0.3]));

  // the stations (services) with a hood above
  const stations = new THREE.Group();
  const names = ['Dosa', 'Grill', 'Coffee', 'Desserts'];
  [2.6, 5.6, 8.6, 11.6].forEach((x0, i) => {
    const g = new THREE.Group();
    g.add(at(rbox(2.5, 1.0, 1.5, C.navy, { r: 0.03 }), 0, 0.5, 0));
    g.add(at(rbox(2.6, 0.06, 1.6, C.steel, { r: 0.015, mat: { metalness: 0.45, roughness: 0.4 } }), 0, 1.03, 0));
    if (i === 0) { g.add(at(cyl(0.6, 0.6, 0.05, '#2a2724', 28), 0, 1.09, 0)); g.add(at(cyl(0.42, 0.42, 0.02, C.honey, 28), 0, 1.12, 0)); D.dosa = g; }
    if (i === 1) { g.add(at(rbox(2.0, 0.08, 1.1, '#2c2a28', { r: 0.01 }), 0, 1.1, 0)); for (let k = 0; k < 3; k++) g.add(at(rbox(0.36, 0.06, 0.22, C.burgundyDeep, { r: 0.02 }), -0.6 + k * 0.6, 1.17, 0)); }
    if (i === 2) { g.add(at(rbox(1.1, 0.9, 0.7, C.steel, { r: 0.05, mat: { metalness: 0.5, roughness: 0.35 } }), -0.3, 1.5, -0.25)); g.add(at(cyl(0.09, 0.07, 0.16, C.paper, 12), 0.7, 1.14, 0.2)); g.add(at(cyl(0.09, 0.07, 0.16, C.paper, 12), 0.95, 1.14, -0.1)); }
    if (i === 3) {
      g.add(at(new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.7, 1.1), new THREE.MeshPhysicalMaterial({ color: '#eef3f3', transparent: true, opacity: 0.35, roughness: 0.05 })), 0, 1.42, 0));
      g.add(at(cyl(0.25, 0.25, 0.24, C.rose, 20), -0.5, 1.18, 0), at(cyl(0.25, 0.25, 0.24, C.burgundy, 20), 0.2, 1.18, 0), at(cyl(0.18, 0.18, 0.2, C.honeyLight, 20), 0.75, 1.16, 0.1));
    }
    const label = textPlane(names[i].toUpperCase(), 1.6, 0.26, { w: 512, h: 84, bg: 'rgba(0,0,0,0)', fg: C.navy, font: '600 52px "Inter Variable"' });
    label.position.set(0, 3.05, 0.66);
    g.add(label);
    g.position.set(x0 + 1.25, 0, 0.8);
    stations.add(g);
  });
  stations.add(at(rbox(12.1, 0.55, 1.3, C.steel, { r: 0.04, mat: { metalness: 0.35, roughness: 0.45 } }), 8.4, 3.05, 0.65));
  scene.add(tag(stations, 'stations', [6.9, 3.9, 0.9]));

  // cooks; the extra cook appears in rush hour
  const cooks = new THREE.Group();
  [3.9, 6.9, 9.9].forEach((x, i) => {
    const c = person({ body: C.paper, skin: C.skin[(i * 2) % 5], hair: C.navyDeep, apron: C.navy, hat: C.paper });
    c.rotation.y = Math.PI;
    cooks.add(at(c, x, 0, 2.2));
  });
  scene.add(tag(cooks, 'stations', [6.9, 3.9, 0.9]));
  D.cooks = cooks.children;
  // the kitchen floor can be walked: keep visitors out of the counters
  D.obstacles.push({ box: [1.3, 0, 14.2, 1.6] }, { box: [2.9, 2.95, 13.1, 4.15] }, { box: [15.1, 0, 17.7, 1.5] }, { box: [15.4, 5.25, 17.8, 6.45] });
  const extra = person({ body: C.paper, skin: C.skin[3], hair: C.woodDark, apron: C.honey, hat: C.paper });
  extra.rotation.y = Math.PI;
  extra.position.set(8.1, 0, 2.45);
  extra.visible = false;
  scene.add(tag(extra, 'rush', [8.1, 2.6, 2.45]));
  D.extraCook = extra;

  // prep counter (cache)
  const prep = new THREE.Group();
  prep.add(at(rbox(10, 0.95, 1.0, C.navySoft, { r: 0.03 }), 0, 0.475, 0));
  prep.add(at(rbox(10.1, 0.06, 1.1, C.marble, { r: 0.015, mat: { roughness: 0.35 } }), 0, 0.98, 0));
  [C.rose, C.cream, C.leaf, C.honey, C.cream, C.rose, C.leaf].forEach((col, i) => {
    prep.add(at(cyl(0.3, 0.22, 0.18, C.paper, 18), -4.1 + i * 1.35, 1.1, 0));
    prep.add(at(cyl(0.26, 0.26, 0.02, col, 18), -4.1 + i * 1.35, 1.19, 0));
  });
  prep.position.set(8, 0, 3.55);
  scene.add(tag(prep, 'prep', [6.6, 2.0, 3.55]));

  // head chef (orchestrator)
  const chef = person({ body: C.paper, skin: C.skin[1], hair: C.navyDeep, apron: C.burgundy, hat: C.paper, h: 1.78 });
  chef.rotation.y = -Math.PI / 2 + 0.4;
  chef.position.set(14.4, 0, 4.4);
  scene.add(tag(chef, 'chef', [14.4, 2.7, 4.4]));
  D.chef = chef;

  // the pass (API gateway) with heat lamps
  const pass = new THREE.Group();
  pass.add(at(rbox(11, 1.1, 0.9, C.navy, { r: 0.03 }), 0, 0.55, 0));
  pass.add(at(rbox(11.2, 0.06, 1.05, C.steel, { r: 0.015, mat: { metalness: 0.45, roughness: 0.35 } }), 0, 1.13, 0));
  for (let i = 0; i < 4; i++) {
    const x = -4.1 + i * 2.75;
    const shadeM = new THREE.MeshStandardMaterial({ color: C.honey, emissive: C.honeyLight, emissiveIntensity: 0.3, roughness: 0.55, side: THREE.DoubleSide });
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.32, 0.26, 24, 1, true), shadeM);
    sh.castShadow = true;
    pass.add(at(sh, x, 2.55, 0), at(cyl(0.008, 0.008, H - 2.7, C.navy, 6, { cast: false }), x, 2.68 + (H - 2.7) / 2, 0));
    D.pendants.push(shadeM);
  }
  [-3, 0.2, 3.1].forEach((x) => pass.add(at(cyl(0.22, 0.2, 0.03, C.paper, 22), x, 1.18, 0.05)));
  pass.position.set(8.5, 0, 5.85);
  scene.add(tag(pass, 'pass', [11.5, 2.2, 5.9]));
  D.obstacles.push({ box: [2.8, 5.2, 14.2, 6.5] });

  // ticket rail (queue): 24 tickets, shown as the queue fills
  const rail = new THREE.Group();
  rail.add(at(rbox(11, 0.05, 0.05, C.steel, { r: 0.01, mat: { metalness: 0.5, roughness: 0.3 } }), 0, 0, 0));
  for (let i = 0; i < 24; i++) {
    const t = at(rbox(0.26, 0.36, 0.012, C.paper, { r: 0.004 }), -5.1 + i * 0.44, -0.2, 0.04);
    t.visible = i < 3;
    rail.add(t);
    D.tickets.push(t);
  }
  rail.position.set(8.5, 2.05, 5.6);
  scene.add(tag(rail, 'rail', [5.3, 2.9, 5.6]));

  // takeaway shelf and the rider outside (CDN / edge)
  const rider = new THREE.Group();
  rider.add(at(rbox(2.3, 1.1, 1.0, C.wood, { r: 0.03 }), 16.6, 0.55, 5.85));
  rider.add(at(rbox(0.5, 0.45, 0.4, C.honeyLight, { r: 0.02 }), 16.1, 1.33, 5.85), at(rbox(0.5, 0.55, 0.4, '#c9a774', { r: 0.02 }), 16.9, 1.38, 5.85));
  const scooter = new THREE.Group();
  for (const z of [-1.0, 1.0]) {
    const w = cyl(0.3, 0.3, 0.14, C.navyDeep, 20);
    w.rotation.x = Math.PI / 2;
    w.rotation.z = Math.PI / 2;
    scooter.add(at(w, 0, 0.3, z));
  }
  scooter.add(at(rbox(0.42, 0.3, 2.1, C.burgundy, { r: 0.08 }), 0, 0.5, 0));
  scooter.add(at(rbox(0.36, 0.1, 0.8, C.navy, { r: 0.04 }), 0, 0.72, 0.4));
  scooter.add(at(rbox(0.12, 1.0, 0.14, C.burgundy, { r: 0.04 }), 0, 0.95, -0.85));
  scooter.add(at(rbox(0.7, 0.6, 0.7, C.honey, { r: 0.05 }), 0, 1.1, 0.75));
  scooter.position.set(20.2, 0, 6.2);
  rider.add(scooter);
  const rp = person({ body: C.burgundy, skin: C.skin[4], hair: C.navyDeep });
  rp.rotation.y = -Math.PI / 2;
  rider.add(at(rp, 19.2, 0, 5.4));
  scene.add(tag(rider, 'rider', [19.6, 2.6, 5.9]));

  // ── dining room
  const bouncer = person({ body: C.navyDeep, skin: C.skin[2], h: 1.9 });
  bouncer.rotation.y = Math.PI / 2;
  bouncer.position.set(1.2, 0, 9.4);
  scene.add(tag(bouncer, 'bouncer', [1.2, 2.5, 9.4]));
  D.obstacles.push({ circle: [1.2, 9.4, 0.5] });

  const host = new THREE.Group();
  host.add(at(rbox(0.6, 1.15, 0.9, C.wood, { r: 0.03 }), 0, 0.575, 0));
  host.add(at(rbox(0.7, 0.05, 1.0, C.burgundy, { r: 0.015 }), 0, 1.17, 0));
  host.add(at(rbox(0.3, 0.02, 0.4, C.paper, { r: 0.005 }), 0, 1.2, 0.05));
  host.add(at(cyl(0.012, 0.012, 0.3, C.navy, 8), 0, 1.35, -0.3), at(cyl(0.06, 0.14, 0.14, C.honey, 16, { mat: { emissive: C.honey, emissiveIntensity: 0.4 } }), 0, 1.52, -0.3));
  const hp = person({ body: C.burgundy, skin: C.skin[0], hair: C.woodDark, h: 1.64 });
  hp.rotation.y = -Math.PI / 2;
  host.add(at(hp, 0.6, 0, 0));
  host.position.set(3.3, 0, 9.25);
  scene.add(tag(host, 'host', [3.5, 2.4, 9.25]));
  D.obstacles.push({ box: [2.8, 8.6, 4.3, 9.9] });

  // manager's clipboard on the wall (monitoring)
  const clip = new THREE.Group();
  clip.add(at(rbox(0.05, 0.9, 0.7, C.wood, { r: 0.01 }), 0, 0, 0));
  clip.add(at(rbox(0.02, 0.72, 0.58, C.paper, { r: 0.004 }), 0.03, -0.04, 0));
  for (let i = 0; i < 4; i++) clip.add(at(rbox(0.01, 0.025, 0.4 - (i % 2) * 0.12, C.navySoft, {}), 0.045, 0.16 - i * 0.14, 0));
  clip.position.set(0.04, 2.1, 9.4);
  scene.add(tag(clip, 'clipboard', [0.1, 2.9, 9.4]));

  // tables, burgundy chairs and guests (clients)
  const guests = [C.rose, C.navySoft, C.honey, C.roseDeep, C.burgundy];
  const tables = new THREE.Group();
  const table = (x, z, seats) => {
    const g = new THREE.Group();
    g.add(at(cyl(0.05, 0.05, 0.72, C.navy, 10), 0, 0.36, 0), at(cyl(0.28, 0.32, 0.04, C.navy, 18), 0, 0.02, 0));
    g.add(at(cyl(0.55, 0.55, 0.045, C.marble, 28, { mat: { roughness: 0.35 } }), 0, 0.74, 0));
    g.add(at(cyl(0.05, 0.04, 0.09, C.paper, 12), 0.15, 0.81, 0.05), at(cyl(0.16, 0.15, 0.02, C.paper, 18), -0.15, 0.775, -0.05));
    seats.forEach(([a, guest], i) => {
      const ch = new THREE.Group();
      ch.add(at(rbox(0.44, 0.06, 0.44, C.burgundy, { r: 0.02 }), 0, 0.46, 0));
      ch.add(at(rbox(0.44, 0.52, 0.05, C.burgundy, { r: 0.02 }), 0, 0.73, -0.2));
      for (const [lx, lz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) ch.add(at(cyl(0.02, 0.02, 0.44, C.navy, 6), lx, 0.22, lz));
      if (guest) ch.add(person({ body: guests[(i + Math.round(x)) % 5], skin: C.skin[(i + Math.round(z)) % 5], hair: [C.navyDeep, C.woodDark, C.burgundyDeep][i % 3], seated: true, h: 1.6 }));
      ch.position.set(Math.sin(a) * 0.85, 0, Math.cos(a) * 0.85);
      ch.rotation.y = a + Math.PI;
      g.add(ch);
    });
    g.position.set(x, 0, z);
    tables.add(g);
    D.obstacles.push({ circle: [x, z, 1.35] });
    const shadeM = new THREE.MeshStandardMaterial({ color: C.honey, emissive: C.honeyLight, emissiveIntensity: 0.3, roughness: 0.55, side: THREE.DoubleSide });
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.34, 0.28, 24, 1, true), shadeM);
    scene.add(at(sh, x, 2.65, z), at(cyl(0.008, 0.008, H - 2.8, C.navy, 6, { cast: false }), x, 2.8 + (H - 2.8) / 2, z));
    D.pendants.push(shadeM);
    const pl = new THREE.PointLight(C.honeyLight, 0, 6, 1.8);
    pl.position.set(x, 2.4, z);
    scene.add(pl);
    D.nightLights.push(pl);
  };
  table(7.2, 10.4, [[0, true], [Math.PI, true]]);
  table(11.6, 11.8, [[Math.PI / 2, true], [-Math.PI / 2, false]]);
  table(15.0, 9.4, [[0, true], [-Math.PI / 2, true]]);
  scene.add(tag(tables, 'customer', [7.2, 2.2, 10.4]));

  // the waiter walks a loop between the pass and the tables (load balancer)
  const waiter = person({ body: C.cream, skin: C.skin[1], hair: C.navyDeep, apron: C.burgundy, tray: true });
  waiter.position.set(9.2, 0, 8.2);
  scene.add(tag(waiter, 'waiter', [9.2, 2.5, 8.2]));
  D.waiter = waiter;

  // a potted plant in the front corner
  const plant = new THREE.Group();
  plant.add(at(cyl(0.38, 0.3, 0.7, C.burgundy, 18), 0, 0.35, 0));
  for (let i = 0; i < 7; i++) {
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), mat(C.leaf, { flatShading: true }));
    b.castShadow = true;
    plant.add(at(b, Math.cos(i) * 0.22, 1.0 + (i % 3) * 0.25, Math.sin(i) * 0.22));
  }
  plant.position.set(17, 0, 13);
  scene.add(plant);
  D.obstacles.push({ circle: [17, 13, 0.6] });

  // a picture on the back wall
  scene.add(at(rbox(1.9, 0.75, 0.06, C.honey, { r: 0.02 }), 16.3, 3.75, 0.05), at(rbox(1.7, 0.58, 0.07, C.navySoft, { r: 0.01 }), 16.3, 3.75, 0.06));

  return D;
}
