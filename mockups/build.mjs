// node mockups/build.mjs → mockups/index.html (three moods of the same café)
import { writeFileSync } from 'node:fs';
import { buildScene } from '../src/lib/scene.js';
import { themes } from '../src/lib/themes.js';
import { byId, courses, concepts } from '../src/data/concepts.js';

const labels = { sign: 'DNS', door: 'Entry point', bouncer: 'Firewall', host: 'Auth', customer: 'Client', waiter: 'Load balancer', pass: 'API gateway', rail: 'Queue', chef: 'Orchestrator', stations: 'Services', prep: 'Cache', pantry: 'Database', freezer: 'Cold storage', alarm: 'Alerts', clipboard: 'Monitoring', breaker: 'Circuit breaker', rider: 'CDN', rush: 'Autoscaling' };

function mood(key, t, open) {
  const sc = buildScene(t);
  const p = t.page;
  const pins = sc.pins.map(({ id, at }) => `<g class="pin${id === open ? ' on' : ''}" transform="translate(${at[0]} ${at[1]})"><circle r="11" class="halo"/><circle r="5.5" class="dot"/><g class="tag"><rect x="9" y="-10" rx="10" height="20" width="${labels[id].length * 6.6 + 16}"/><text x="17" y="4">${labels[id]}</text></g></g>`).join('');
  const c = byId[open];
  const svg = (inner, cls) => `<svg class="layer ${cls}" viewBox="${sc.viewBox}" aria-hidden="true">${inner}</svg>`;
  const board = courses.map((co) => `<div class="course"><h4>${co.title}</h4><ul>${concepts.filter((x) => x.course === co.id).slice(0, 5).map((x) => `<li><span>${x.kitchen}</span><i></i><b>${x.cloud}</b></li>`).join('')}<li class="more">+ ${concepts.filter((x) => x.course === co.id).length - 5} more</li></ul></div>`).join('');
  return `
<section class="mood mood-${key}" style="--bg:${p.bg};--bg-hi:${p.bgHi};--ink:${p.ink};--ink-2:${p.ink2};--ink-3:${p.ink3};--line:${p.line};--surface:${p.surface};--accent:${p.accent};--accent-ink:${p.accentInk};--board:${p.board};--board-ink:${p.boardInk};--board-ink-2:${p.boardInk2}">
  <div class="tagline mono">Mood ${key === 'irani' ? 'A' : key === 'night' ? 'B' : 'C'} · ${t.name}</div>
  <header class="bar">
    <a class="word"><span class="serif">The System Diner</span><small class="mono">a kitchen that is a systems diagram</small></a>
    <nav class="controls">
      <div class="seg" role="group"><button class="on">Kitchen</button><button>Cloud</button></div>
      <button class="btn primary">Place an order</button>
      <label class="switch"><span class="knob"></span>Rush hour</label>
    </nav>
  </header>
  <div class="stage">
    <div class="scene">
      ${svg(sc.back, 'back')}${svg(sc.mid, 'mid')}${svg(sc.front, 'front')}
      <svg class="layer pins" viewBox="${sc.viewBox}">${pins}</svg>
    </div>
    <aside class="card">
      <p class="eyebrow mono">Starters · 08</p>
      <h3 class="serif">${c.kitchen} <em>is a</em> ${c.cloud.toLowerCase()}</h3>
      <div class="cols">
        <div><p class="k mono">In the kitchen</p><p>${c.k}</p></div>
        <div><p class="k mono">In the cloud</p><p>${c.c}</p></div>
      </div>
      <p class="seen"><span class="mono">You’ll meet it as</span> ${c.seen}</p>
      <p class="note serif"><em>“Where I’ve seen it at work: your line goes here.”</em></p>
      <div class="cardnav"><button class="btn">← Bouncer</button><button class="btn">The pass →</button></div>
    </aside>
  </div>
  <div class="board"><div class="board-head"><h3 class="serif">Today’s menu</h3><p class="mono">Every dish is a system design idea. Tap one.</p></div><div class="courses">${board}</div></div>
</section>`;
}

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>The System Diner · mood mockups</title>
<link rel="stylesheet" href="../node_modules/@fontsource/instrument-serif/400.css">
<link rel="stylesheet" href="../node_modules/@fontsource/instrument-serif/400-italic.css">
<link rel="stylesheet" href="../node_modules/@fontsource-variable/instrument-sans/index.css">
<link rel="stylesheet" href="../node_modules/@fontsource-variable/jetbrains-mono/index.css">
<link rel="stylesheet" href="mock.css">
</head><body>
${mood('irani', themes.irani, 'waiter')}
${mood('night', themes.night, 'waiter')}
${mood('model', themes.model, 'waiter')}
</body></html>`;
writeFileSync(new URL('./index.html', import.meta.url), html);
console.log('ok');
