# The System Diner: design

## Intent
A small, cosy, slightly 3D café seen from one angle, where the kitchen is a working systems diagram.
Each thing in the café stands for a system design idea, from the basics (client, DNS) to running in
production (autoscaling, circuit breakers). It is its own site, linked from the portfolio as a sticker
at `/system-cafe`.

## Goals
- Teach every core system design concept through one familiar place, starting with the basics.
- Feel crafted and specific (an Irani café), not cartoonish or generic.
- Fast and free: static HTML, no runtime libraries, free hosting.
- Works at phone width and without JavaScript.

## Non-goals
- A fully explorable 3D world. One fixed angle that tilts a little.
- Accounts, comments or a backend.

## Anti-goals
- Cartoon style, glassmorphism, heavy 3D libraries on first load.
- Anything that slows the portfolio's home page (the café is a separate site; the portfolio only adds a sticker).

## Look
- Mood A, "Irani café": green tiled dado, cream walls, marble tops, bentwood, checkerboard floor, haldi accent.
- Dark mode uses mood B, "Night service" (same scene, lamplit palette).
- Fonts shared with the portfolio: Instrument Serif (display), Instrument Sans (text), JetBrains Mono (small print).

## Approaches considered
1. **Isometric SVG drawn in code, tilted with CSS 3D (picked).** Rendered at build time into the HTML,
   ~10 KB gzipped per palette, no libraries, sharp at any size, works without JS.
2. Three.js scene. Closest to the jesse-zhou.com mood, but ~600 KB+ and needs modelled assets.
3. A pre-rendered illustration with hotspots. Light, but every change needs redrawing by hand.

## How it works
- `src/lib/scene.js` draws the café as three SVG layers (back, mid, front) plus a pins layer; the page
  stacks them and tilts them with the pointer (desktop) or the phone's motion (after a tap; iOS needs permission).
- `src/data/concepts.js` holds every kitchen → cloud match (course, kitchen text, cloud text, "you'll meet it as",
  and `note`, a line in Harshitha's words, hidden while empty) and the route for "Place an order".
- Interactions:
  - **Tap a thing**: side panel on desktop, bottom sheet on phone. In the kitchen / In the cloud / You'll meet it as / note.
  - **Kitchen / Cloud switch**: Cloud shows every cloud label and draws the request path as a dashed diagram.
  - **Place an order**: pick a dish, then step through the route with Next; at the prep counter choose cache hit or miss.
  - **Rush hour**: orders flood in, tickets build on the rail, the head chef adds a cook past a threshold, the queue drains;
    a "trip the dosa breaker" button shows a circuit breaker opening and closing.
  - **Chalkboard menu**: every concept in three courses; plain HTML `<details>`, so it is the no-JS and slow-phone fallback.
- Reduced motion: no tilt, no animated tokens or flowing lines.

## Hosting (free)
- Astro static build into `dist/system-cafe/`, deployed as a Render static site (`render.yaml`), like the Maze and Hangman games.
- Portfolio `vercel.json` gets two rewrites (`/system-cafe` and `/system-cafe/:path*`) and a sticker in `stickers.json`.

## Left to the builder
Exact copy of captions, timings of the rush simulation, pin placement.
