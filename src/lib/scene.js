// The café, drawn in code as an isometric diorama.
// buildScene(theme) returns three SVG layers (back, mid, front) plus a pins layer,
// all sharing one viewBox, so the page can stack them and tilt them with a little depth.
// It runs at build time (Astro) and in the mockup page; it ships no runtime code.

const S = 24; // pixels per unit
const CX = Math.cos(Math.PI / 6);
const SY = 0.5;

const X = 18; // room width (runs right-down on screen)
const Y = 14; // room depth (runs left-down on screen)
const H = 6.4; // wall height

// ───────── helpers ─────────
const r1 = (n) => Math.round(n * 10) / 10;
function P(x, y, z = 0) {
  return [(x - y) * CX * S, (x + y) * SY * S - z * S];
}
const pts = (arr) => arr.map((p) => p.map(r1).join(',')).join(' ');

function hex(c) {
  const n = c.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16));
}
function toHex(rgb) {
  return '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}
export function shade(c, k) {
  if (!c || c[0] !== '#') return c;
  const [r, g, b] = hex(c);
  if (k <= 1) return toHex([r * k, g * k, b * k]);
  const t = k - 1;
  return toHex([r + (255 - r) * t, g + (255 - g) * t, b + (255 - b) * t]);
}

function attrs(o = {}) {
  return Object.entries(o)
    .filter(([, v]) => v !== undefined && v !== null && v !== false)
    .map(([k, v]) => ` ${k}="${v}"`)
    .join('');
}

// ───────── a little drawing kit bound to a theme ─────────
function kit(t) {
  const edge = t.edge;
  const sw = t.edgeWidth ?? 0.8;
  const poly = (p, fill, extra = {}) =>
    `<polygon points="${pts(p)}"${attrs({ fill, stroke: extra.stroke ?? edge, 'stroke-width': extra.sw ?? sw, 'stroke-linejoin': 'round', class: extra.class, opacity: extra.opacity })}/>`;

  // box with its three visible faces: top, the +y face (lit), the +x face (shaded)
  function box(x, y, z, w, d, h, color, o = {}) {
    const top = o.top ?? color;
    const L = o.left ?? shade(color, t.lit ?? 0.88);
    const R = o.right ?? shade(color, t.dim ?? 0.72);
    return (
      poly([P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h)], L, o) +
      poly([P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x + w, y, z + h)], R, o) +
      poly([P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)], top, o)
    );
  }

  // vertical cylinder
  function cyl(x, y, z, r, h, color, o = {}) {
    const [cx, by] = P(x, y, z);
    const ty = by - h * S;
    const rx = r * S * 1.2247;
    const ry = r * S * 0.7071;
    const side = o.side ?? shade(color, t.lit ?? 0.86);
    return (
      `<path d="M${r1(cx - rx)},${r1(ty)} L${r1(cx - rx)},${r1(by)} A${r1(rx)},${r1(ry)} 0 0 0 ${r1(cx + rx)},${r1(by)} L${r1(cx + rx)},${r1(ty)} Z" fill="${side}" stroke="${o.stroke ?? edge}" stroke-width="${sw}"/>` +
      `<ellipse cx="${r1(cx)}" cy="${r1(ty)}" rx="${r1(rx)}" ry="${r1(ry)}" fill="${o.top ?? color}" stroke="${o.stroke ?? edge}" stroke-width="${sw}"/>`
    );
  }

  // flat ellipse on the floor (or any height)
  function disc(x, y, z, r, fill, o = {}) {
    const [cx, cy] = P(x, y, z);
    return `<ellipse cx="${r1(cx)}" cy="${r1(cy)}" rx="${r1(r * S * 1.2247)}" ry="${r1(r * S * 0.7071)}"${attrs({ fill, stroke: o.stroke ?? 'none', 'stroke-width': o.sw, opacity: o.opacity, class: o.class })}/>`;
  }

  // a model figure: a soft capsule body and a round head, like people in an architect's model
  function figure(x, y, color, o = {}) {
    const k = o.scale ?? 1;
    const seated = o.seated;
    const z0 = o.z ?? (seated ? 0.95 : 0);
    const bodyH = (seated ? 0.75 : 1.3) * k;
    const w = 0.3 * S * k;
    const [cx, by] = P(x, y, z0);
    const ty = by - bodyH * S;
    const headR = 0.21 * S * k;
    const hy = ty - headR * 0.9 - 2;
    const dark = shade(color, 0.78);
    let s = '';
    if (!seated) s += `<ellipse cx="${r1(cx + 3)}" cy="${r1(by + 1)}" rx="${r1(w * 1.5)}" ry="${r1(w * 0.6)}" fill="${t.shadow}"/>`;
    s += `<path d="M${r1(cx - w)},${r1(by)} L${r1(cx - w)},${r1(ty + w)} Q${r1(cx - w)},${r1(ty)} ${r1(cx)},${r1(ty)} Q${r1(cx + w)},${r1(ty)} ${r1(cx + w)},${r1(ty + w)} L${r1(cx + w)},${r1(by)} Z" fill="${color}" stroke="${edge}" stroke-width="${sw}"/>`;
    s += `<path d="M${r1(cx)},${r1(ty)} Q${r1(cx + w)},${r1(ty)} ${r1(cx + w)},${r1(ty + w)} L${r1(cx + w)},${r1(by)} L${r1(cx)},${r1(by)} Z" fill="${dark}" opacity="0.55"/>`;
    if (o.apron) s += `<rect x="${r1(cx - w * 0.75)}" y="${r1(ty + w * 1.4)}" width="${r1(w * 1.5)}" height="${r1(bodyH * S - w * 1.6)}" rx="2" fill="${o.apron}" opacity="0.9"/>`;
    s += `<circle cx="${r1(cx)}" cy="${r1(hy)}" r="${r1(headR)}" fill="${o.head ?? color}" stroke="${edge}" stroke-width="${sw}"/>`;
    if (o.cap) s += `<path d="M${r1(cx - headR)},${r1(hy - 1)} A${r1(headR)},${r1(headR)} 0 0 1 ${r1(cx + headR)},${r1(hy - 1)} Z" fill="${o.cap}"/>`;
    if (o.tray) {
      const [tx, tyy] = [cx + w * 1.8, ty + w * 0.6];
      s += `<ellipse cx="${r1(tx)}" cy="${r1(tyy)}" rx="${r1(w * 1.3)}" ry="${r1(w * 0.45)}" fill="${t.steel}" stroke="${edge}" stroke-width="${sw}"/>`;
      s += `<ellipse cx="${r1(tx)}" cy="${r1(tyy - 2)}" rx="${r1(w * 0.6)}" ry="${r1(w * 0.22)}" fill="${t.plate}"/>`;
    }
    if (o.clip) s += `<rect x="${r1(cx - w * 1.9)}" y="${r1(ty + w * 0.4)}" width="${r1(w * 1.1)}" height="${r1(w * 1.4)}" rx="1.5" fill="${t.paper}" stroke="${edge}" stroke-width="${sw}"/>`;
    return s;
  }

  // a rectangle painted on the back wall (plane y = 0), or the left wall (plane x = 0)
  const onBack = (x0, x1, z0, z1, fill, o = {}) => poly([P(x0, 0, z0), P(x1, 0, z0), P(x1, 0, z1), P(x0, 0, z1)], fill, o);
  const onLeft = (y0, y1, z0, z1, fill, o = {}) => poly([P(0, y0, z0), P(0, y1, z0), P(0, y1, z1), P(0, y0, z1)], fill, o);

  // text laid on a plane: 'back' runs along +x, 'left' along -y (so it reads left to right), 'front' (a +y face) along +x
  function planeText(plane, at, str, o = {}) {
    const [ex, ey] = P(...at);
    const m = plane === 'left' ? `matrix(${r1(CX * 100) / 100},-0.5,0,1,${r1(ex)},${r1(ey)})` : `matrix(${r1(CX * 100) / 100},0.5,0,1,${r1(ex)},${r1(ey)})`;
    return `<text transform="${m}"${attrs({ class: o.class ?? 'st-label', fill: o.fill ?? t.ink, 'font-size': o.size ?? 9, 'text-anchor': o.anchor ?? 'middle', 'letter-spacing': o.ls })}>${str}</text>`;
  }

  return { poly, box, cyl, disc, figure, onBack, onLeft, planeText };
}

// where each pin floats (a 3D point just above the thing)
export const pinAt = {
  sign: [0, 11.3, 6.1],
  door: [0, 10.6, 3.5],
  bouncer: [1.3, 9.3, 2.6],
  host: [3.4, 8.4, 2.4],
  customer: [1.25, 11.6, 1.9],
  waiter: [9.2, 8.2, 2.6],
  pass: [12.5, 6.1, 2.2],
  rail: [6.2, 5.75, 3.7],
  chef: [14.3, 4.4, 2.7],
  stations: [4.4, 1.35, 5.4],
  prep: [7.0, 3.6, 2.2],
  pantry: [0.7, 2.4, 5.6],
  freezer: [16.3, 0, 5.0],
  alarm: [11.7, 0, 6.2],
  clipboard: [0, 7.2, 4.2],
  breaker: [1.8, 0, 3.6],
  rider: [20.0, 6.6, 2.8],
  rush: [8.6, 2.3, 2.8],
};

export function pinPoint(id) {
  return P(...pinAt[id]);
}

// ───────── the scene ─────────
export function buildScene(t, opts = {}) {
  const K = kit(t);
  const { box, cyl, disc, figure, onBack, onLeft, planeText, poly } = K;
  const spot = (id, label, inner) =>
    `<g class="spot" data-spot="${id}"><title>${label}</title>${inner}</g>`;

  // ── back layer: the shell of the room and everything fixed to the walls
  let back = '';
  // plinth under the whole diorama, and the pavement to the right
  back += box(-0.5, -0.5, -0.7, X + 4.4, Y + 0.5, 0.7, t.plinth, { stroke: t.plinthEdge });
  back += poly([P(X, 0, 0.01), P(X + 3.9, 0, 0.01), P(X + 3.9, Y, 0.01), P(X, Y, 0.01)], t.pavement);
  for (let i = 1; i < 7; i++) back += poly([P(X, i * 2, 0.02), P(X + 3.9, i * 2, 0.02)], 'none', { stroke: t.pavementLine, sw: 0.8 });
  back += poly([P(X + 3.9, 0, 0.02), P(X + 3.9, Y, 0.02)], 'none', { stroke: t.kerb, sw: 3 });

  // floors: plain tile in the kitchen, checkerboard in the dining room
  back += poly([P(0, 0), P(X, 0), P(X, 6.6), P(0, 6.6)], t.kFloor);
  back += poly([P(0, 6.6), P(X, 6.6), P(X, Y), P(0, Y)], t.floorA);
  back += `<g fill="${t.floorB}">` +
    Array.from({ length: X }, (_, i) =>
      Array.from({ length: Y - 7 }, (_, jj) => {
        const j = jj + 7;
        return (i + j) % 2 === 0 ? `<polygon points="${pts([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)])}"/>` : '';
      }).join(''),
    ).join('') + `</g>`;
  back += poly([P(0, 6.6), P(0, 7), P(X, 7), P(X, 6.6)], t.trim, { sw: 0 });
  // kitchen floor grid
  let grid = '';
  for (let i = 1; i < X; i += 1.5) grid += `<line x1="${r1(P(i, 0)[0])}" y1="${r1(P(i, 0)[1])}" x2="${r1(P(i, 6.6)[0])}" y2="${r1(P(i, 6.6)[1])}"/>`;
  for (let j = 1.5; j < 6.6; j += 1.5) grid += `<line x1="${r1(P(0, j)[0])}" y1="${r1(P(0, j)[1])}" x2="${r1(P(X, j)[0])}" y2="${r1(P(X, j)[1])}"/>`;
  back += `<g stroke="${t.kFloorLine}" stroke-width="0.7">${grid}</g>`;

  // walls with thickness
  back += box(-0.45, -0.45, 0, X + 0.45, 0.45, H, t.wallHigh, { left: t.wallHigh, top: t.wallCap });
  back += box(-0.45, 0, 0, 0.45, Y, H, t.wallHigh, { right: shade(t.wallHigh, 0.86), top: t.wallCap });
  // tiled dado on both walls
  back += onBack(0, X, 0, 2.8, t.tile);
  back += onLeft(0, Y, 0, 2.8, shade(t.tile, 0.86));
  let tiles = '';
  for (let x = 0.6; x < X; x += 0.6) tiles += `<line x1="${r1(P(x, 0, 0)[0])}" y1="${r1(P(x, 0, 0)[1])}" x2="${r1(P(x, 0, 2.8)[0])}" y2="${r1(P(x, 0, 2.8)[1])}"/>`;
  for (let z = 0.6; z < 2.8; z += 0.6) tiles += `<line x1="${r1(P(0, 0, z)[0])}" y1="${r1(P(0, 0, z)[1])}" x2="${r1(P(X, 0, z)[0])}" y2="${r1(P(X, 0, z)[1])}"/>`;
  for (let y = 0.6; y < Y; y += 0.6) tiles += `<line x1="${r1(P(0, y, 0)[0])}" y1="${r1(P(0, y, 0)[1])}" x2="${r1(P(0, y, 2.8)[0])}" y2="${r1(P(0, y, 2.8)[1])}"/>`;
  for (let z = 0.6; z < 2.8; z += 0.6) tiles += `<line x1="${r1(P(0, 0, z)[0])}" y1="${r1(P(0, 0, z)[1])}" x2="${r1(P(0, Y, z)[0])}" y2="${r1(P(0, Y, z)[1])}"/>`;
  back += `<g stroke="${t.tileLine}" stroke-width="0.6">${tiles}</g>`;
  back += onBack(0, X, 2.8, 3.0, t.trim, { sw: 0 });
  back += onLeft(0, Y, 2.8, 3.0, shade(t.trim, 0.86), { sw: 0 });

  // window on the left wall, over the dining room
  back += onLeft(4.2, 8.6, 3.5, 5.6, t.window);
  back += onLeft(4.2, 8.6, 3.5, 5.6, 'none', { stroke: t.trim, sw: 2.2 });
  back += poly([P(0, 6.4, 3.5), P(0, 6.4, 5.6)], 'none', { stroke: t.trim, sw: 1.6 });
  // a framed picture on the back wall
  back += onBack(5.2, 7.6, 3.8, 5.4, t.trim);
  back += onBack(5.4, 7.4, 4.0, 5.2, t.picture);

  // pantry shelves and the fridge (database) against the left wall
  let pantry = '';
  pantry += box(0, 0.35, 0, 1.25, 2.6, 5.1, t.wood);
  for (let z = 1.1; z < 5; z += 1.0) {
    pantry += poly([P(1.25, 0.35, z), P(1.25, 2.95, z)], 'none', { stroke: shade(t.wood, 0.6), sw: 1.4 });
    for (let k = 0; k < 4; k++) pantry += cyl(1.0, 0.75 + k * 0.6, z, 0.17, 0.55, [t.jarA, t.jarB, t.jarC, t.jarA][k]);
  }
  pantry += box(0, 3.25, 0, 1.4, 1.8, 4.6, t.fridge);
  pantry += poly([P(1.4, 3.25, 2.9), P(1.4, 5.05, 2.9)], 'none', { stroke: shade(t.fridge, 0.6), sw: 1 });
  pantry += poly([P(1.4, 4.85, 1.5), P(1.4, 4.85, 2.6)], 'none', { stroke: t.ink, sw: 1.6 });
  back += spot('pantry', 'Pantry and fridge: the database', pantry);

  // walk-in freezer door (cold storage)
  let freezer = onBack(15.2, 17.4, 0, 4.6, t.freezer);
  freezer += onBack(15.4, 17.2, 0.1, 4.4, shade(t.freezer, 1.12));
  freezer += poly([P(15.7, 0, 1.8), P(15.7, 0, 2.8)], 'none', { stroke: t.ink, sw: 2 });
  freezer += planeText('back', [16.3, 0, 3.7], '−18°', { size: 8, fill: shade(t.freezer, 0.45) });
  back += spot('freezer', 'Walk-in freezer: cold storage', freezer);

  // breaker box on the back wall
  let breaker = onBack(1.35, 2.25, 2.3, 3.4, t.steel);
  breaker += onBack(1.5, 1.7, 2.5, 3.0, t.alert, { sw: 0.5 });
  breaker += onBack(1.85, 2.05, 2.7, 3.2, t.ink, { sw: 0.5 });
  back += spot('breaker', 'Breaker box: circuit breaker', breaker);

  // smoke alarm high on the back wall
  const [ax, ay] = P(11.7, 0, 5.75);
  back += spot('alarm', 'Smoke alarm: alerts',
    `<ellipse cx="${r1(ax)}" cy="${r1(ay)}" rx="9" ry="7" fill="${t.paper}" stroke="${t.edge}" stroke-width="0.8"/><circle class="alarm-led" cx="${r1(ax + 2)}" cy="${r1(ay)}" r="1.8" fill="${t.alert}"/>`);

  // stations along the back wall (services), with a hood above
  const stations = [
    { x: 2.6, name: 'DOSA', top: (x) => disc(x + 1.25, 0.85, 1.62, 0.75, t.tawa, { stroke: t.edge, sw: 0.8 }) + disc(x + 1.25, 0.85, 1.63, 0.45, t.dosa) },
    { x: 5.6, name: 'GRILL', top: (x) => box(x + 0.3, 0.3, 1.6, 2.0, 1.0, 0.08, t.grill) },
    { x: 8.6, name: 'COFFEE', top: (x) => box(x + 0.5, 0.2, 1.6, 1.3, 0.8, 1.1, t.steel) + cyl(x + 1.9, 0.9, 1.6, 0.18, 0.3, t.plate) },
    { x: 11.6, name: 'DESSERTS', top: (x) => box(x + 0.2, 0.25, 1.6, 2.2, 1.0, 0.8, t.glass, { opacity: 0.85 }) + cyl(x + 0.8, 0.8, 1.65, 0.25, 0.25, t.cake) + cyl(x + 1.7, 0.8, 1.65, 0.25, 0.25, t.cakeB) },
  ];
  let st = '';
  for (const s of stations) {
    st += `<g class="station st-${s.name.toLowerCase()}">`;
    st += box(s.x, 0, 0, 2.6, 1.6, 1.6, t.counterBase, { top: t.counterTop });
    st += s.top(s.x);
    st += `</g>`;
  }
  st += box(2.4, 0, 4.3, 12.0, 1.35, 0.75, t.hood);
  stations.forEach((s) => (st += planeText('front', [s.x + 1.3, 1.35, 4.47], s.name, { size: 7.5, class: 'st-label st-hood', fill: shade(t.hood, 0.42), ls: 1.2 })));
  back += spot('stations', 'The stations: services', st);

  // ── mid layer: the kitchen floor, the pass, the rail and the people in the kitchen
  let mid = '';
  // cooks
  mid += figure(3.9, 2.25, t.cook, { apron: t.apron, cap: t.capCol });
  mid += figure(6.9, 2.25, t.cook, { apron: t.apron, cap: t.capCol });
  mid += figure(9.9, 2.25, t.cook, { apron: t.apron });
  mid += `<g class="extra-cook" data-spot-extra="rush">${spot('rush', 'Extra cook: autoscaling', figure(8.0, 2.45, t.cook, { apron: t.accent, cap: t.capCol }))}</g>`;

  // prep island (cache)
  let prep = box(3.0, 3.05, 0, 10.0, 1.0, 1.45, t.counterBase, { top: t.marble });
  const bowls = [t.onion, t.batter, t.chutney, t.sambar, t.batter, t.onion, t.chutney];
  bowls.forEach((c, i) => (prep += cyl(3.7 + i * 1.35, 3.55, 1.45, 0.3, 0.22, c, { side: shade(t.plate, 0.85) })));
  mid += spot('prep', 'Prepped ingredients: the cache', prep);

  mid += spot('chef', 'Head chef: orchestrator', figure(14.3, 4.35, t.chefCol, { scale: 1.08, apron: t.ink, clip: true }));

  // the pass with heat lamps
  let pass = box(3.0, 5.4, 0, 11.0, 0.9, 1.7, t.counterBase, { top: t.steelTop });
  for (let i = 0; i < 4; i++) {
    const lx = 4.4 + i * 2.8;
    pass += poly([P(lx, 5.85, 3.6), P(lx, 5.85, H + 0.4)], 'none', { stroke: t.ink, sw: 0.8 });
    pass += cyl(lx, 5.85, 3.3, 0.38, 0.3, t.lamp, { side: t.lamp });
    pass += `<ellipse class="lamp-glow" cx="${r1(P(lx, 5.85, 1.72)[0])}" cy="${r1(P(lx, 5.85, 1.72)[1])}" rx="22" ry="10" fill="${t.glow}"/>`;
  }
  [5.0, 8.2, 11.4].forEach((x) => (pass += disc(x, 5.85, 1.72, 0.42, t.plate, { stroke: t.edge, sw: 0.6 })));
  mid += spot('pass', 'The pass: API gateway', pass);

  // ticket rail (queue): 24 tickets drawn, the page shows as many as the queue holds
  let rail = box(3.0, 5.5, 3.0, 11.0, 0.12, 0.12, t.steel);
  for (let i = 0; i < 24; i++) {
    const tx = 3.25 + i * 0.44;
    rail += `<g class="ticket" data-i="${i}">${poly([P(tx, 5.62, 2.45), P(tx + 0.34, 5.62, 2.45), P(tx + 0.34, 5.62, 3.0), P(tx, 5.62, 3.0)], t.paper, { sw: 0.5 })}</g>`;
  }
  mid += spot('rail', 'Ticket rail: message queue', rail);

  // takeaway shelf and the rider outside (CDN / edge)
  let rider = box(15.3, 5.3, 0, 2.4, 1.0, 1.6, t.wood, { top: t.counterTop });
  rider += box(15.6, 5.5, 1.6, 0.6, 0.5, 0.55, t.bag) + box(16.5, 5.5, 1.6, 0.6, 0.5, 0.7, t.bag);
  // scooter on the pavement
  const wheel = (x, y) => { const [wx, wy] = P(x, y, 0.32); return `<ellipse cx="${r1(wx)}" cy="${r1(wy)}" rx="5.5" ry="7.5" fill="${t.ink}"/>`; };
  rider += wheel(19.9, 4.6) + wheel(19.9, 7.2);
  rider += box(19.65, 4.8, 0.3, 0.5, 2.3, 0.45, t.scooter);
  rider += box(19.6, 6.3, 0.75, 0.6, 0.8, 0.18, t.ink);
  rider += box(19.75, 4.7, 0.6, 0.2, 0.25, 1.0, t.scooter);
  rider += box(19.4, 6.5, 0.95, 1.0, 0.9, 0.85, t.accent);
  rider += figure(20.9, 5.6, t.riderCol, { head: t.ink });
  mid += spot('rider', 'Delivery rider: CDN and edge', rider);

  // ── front layer: the dining room
  let front = '';
  // door in the left wall, with the sign above
  let door = onLeft(10.2, 12.4, 0, 4.0, t.doorway);
  door += poly([P(0, 12.4, 0), P(1.3, 13.1, 0), P(1.3, 13.1, 4.0), P(0, 12.4, 4.0)], t.door);
  door += onLeft(10.2, 12.4, 0, 4.0, 'none', { stroke: t.trim, sw: 2.4 });
  front += spot('door', 'Front door: entry point', door);
  let sign = onLeft(9.3, 13.3, 4.45, 5.75, t.signBg);
  sign += planeText('left', [0, 11.3, 4.92], 'THE SYSTEM DINER', { size: 10, fill: t.signInk, class: 'st-sign', ls: 1.4 });
  sign += planeText('left', [0, 11.3, 4.62], 'est. 2026 · open 24/7', { size: 5.5, fill: t.signInk, class: 'st-label', ls: 0.6 });
  front += spot('sign', 'The signboard: DNS', sign);

  front += spot('clipboard', 'Manager’s clipboard: monitoring',
    onLeft(6.8, 7.7, 2.6, 3.8, t.wood) + onLeft(6.9, 7.6, 2.65, 3.6, t.paper) +
    [2.85, 3.05, 3.25, 3.45].map((z) => poly([P(0, 6.98, z), P(0, 7.5, z)], 'none', { stroke: t.ink3, sw: 0.7 })).join(''));

  front += spot('bouncer', 'Bouncer: firewall', figure(1.3, 9.3, t.bouncerCol, { scale: 1.15, head: shade(t.bouncerCol, 1.25) }));
  front += spot('host', 'Host stand: authentication',
    box(2.85, 8.9, 0, 0.95, 0.7, 1.45, t.wood, { top: t.counterTop }) + cyl(3.3, 9.25, 1.45, 0.1, 0.45, t.accent) + figure(3.35, 8.35, t.staff, { apron: t.ink }));

  // tables with bentwood chairs and seated customers
  const table = (x, y, seats) => {
    let s = '';
    seats.forEach(([dx, dy, col]) => {
      if (dy < 0 || dx < 0) { s += cyl(x + dx, y + dy, 0, 0.34, 0.9, t.woodDark); s += col ? figure(x + dx, y + dy, col, { seated: true }) : ''; }
    });
    s += disc(x + 0.15, y + 0.15, 0, 0.8, t.shadow);
    s += cyl(x, y, 0, 0.1, 1.2, t.woodDark);
    s += cyl(x, y, 1.2, 0.85, 0.08, t.marble);
    s += disc(x - 0.2, y + 0.1, 1.29, 0.22, t.plate) + cyl(x + 0.3, y - 0.2, 1.28, 0.1, 0.22, t.cup);
    seats.forEach(([dx, dy, col]) => {
      if (!(dy < 0 || dx < 0)) { s += cyl(x + dx, y + dy, 0, 0.34, 0.9, t.woodDark); s += col ? figure(x + dx, y + dy, col, { seated: true }) : ''; }
    });
    return s;
  };
  let tables = '';
  tables += table(7.2, 10.4, [[0, -1.2, t.guestA], [0, 1.2, t.guestB]]);
  tables += table(11.6, 11.6, [[-1.2, 0, t.guestC], [1.2, 0, null]]);
  tables += table(15.0, 9.4, [[0, -1.2, t.guestB], [1.2, 0, t.guestA]]);
  front += tables;

  front += spot('waiter', 'Waiter: load balancer', figure(9.2, 8.2, t.staff, { apron: t.ink, tray: true }));
  front += spot('customer', 'Customer: client', `<g class="arriving">${figure(1.25, 11.6, t.guestD)}</g>`);

  // a plant in the front corner
  front += cyl(17.0, 13.0, 0, 0.45, 0.9, t.pot);
  front += `<circle cx="${r1(P(17, 13, 1.6)[0])}" cy="${r1(P(17, 13, 1.6)[1])}" r="15" fill="${t.leaf}" stroke="${t.edge}" stroke-width="0.8"/><circle cx="${r1(P(17, 13, 2.2)[0] - 8)}" cy="${r1(P(17, 13, 2.2)[1])}" r="10" fill="${shade(t.leaf, 1.15)}"/>`;

  // queue outside the door during rush hour (hidden until then)
  let queue = '';
  [[1.6, 13.0], [2.4, 13.4], [3.2, 13.7]].forEach(([x, y], i) => (queue += `<g class="queuer" data-i="${i}">${figure(x, y, [t.guestA, t.guestC, t.guestB][i])}</g>`));
  front += `<g class="queue">${queue}</g>`;

  // ── bounds
  const corners = [P(-0.5, -0.5, H + 0.6), P(X + 4.4, -0.5, 0), P(X + 4.4, Y, -0.7), P(-0.5, Y, -0.7), P(-0.5, -0.5, -0.7), P(-0.5, Y, H)];
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  const pad = 18;
  const vb = [Math.min(...xs) - pad, Math.min(...ys) - pad - 10, Math.max(...xs) - Math.min(...xs) + pad * 2, Math.max(...ys) - Math.min(...ys) + pad * 2 + 10].map(r1);

  const pins = Object.keys(pinAt).map((id) => ({ id, at: P(...pinAt[id]).map(r1) }));

  return { viewBox: vb.join(' '), back, mid, front, pins };
}
