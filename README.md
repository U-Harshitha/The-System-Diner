# The System Diner

A small 3D café whose kitchen is a working systems diagram. The waiter is a load balancer,
the ticket rail is a message queue, the pantry is the database. Walk in from the street, look
around from above, and tap anything to read it "In the kitchen" and "In the cloud". Then watch it work:
place an order and follow its ticket end to end, start rush hour and watch the kitchen autoscale,
switch off the bouncer's rules (firewall, rate limiting), or break the dosa burner (circuit breaker).

![The café on desktop](docs/screenshots/desktop-cafe.png)

## Run it

```bash
npm install
npm run dev      # http://localhost:4321/system-cafe/
npm run build    # static files in dist/system-cafe/
```

## Where things live

| What | File |
|---|---|
| Every kitchen → cloud match, the order route, the dishes | `src/data/concepts.js` |
| The café in 3D: walls, kitchen, people, every clickable thing | `src/three/diorama.js` |
| Camera, walk-in, walking, hover labels, menu cards | `src/three/cafe3d.js` |
| Place an order, Rush hour, The bouncer, The breaker | `src/three/service.js` |
| People and shared shapes, colours | `src/three/world.js`, `src/three/palette.js` |
| The page and the printed menu | `src/pages/index.astro` |
| Styles | `src/styles/diner.css` |

### Adding your own line ("where I've seen it at work")

Each concept in `src/data/concepts.js` has `note: ''`. Write your line there and it appears on
the card and in the menu. Empty notes are hidden.

## Hosting (free)

It's a static site, deployed like the Maze and Hangman games.

1. **Render** → New → Blueprint → pick this repo. `render.yaml` builds it as a free static site and
   serves it at `https://<name>.onrender.com/system-cafe/`.
2. **Portfolio** `vercel.json`, add to `rewrites`:
   ```json
   { "source": "/system-cafe", "destination": "https://the-system-diner.onrender.com/system-cafe/" },
   { "source": "/system-cafe/:path*", "destination": "https://the-system-diner.onrender.com/system-cafe/:path*" }
   ```
3. **Portfolio** `content/stickers.json`, add a sticker with `"href": "/system-cafe"` and `"cta": "Step inside"`.

Static sites on Render don't sleep, so the café loads instantly even on the free plan.

## Built to be light

- One page. The 3D (three.js) is about 140 KB gzipped and loads only on this site, never on the portfolio.
- No images: the café, its signs and its people are built in code.
- Works without JavaScript or WebGL: the printed menu explains every concept.
- Honours reduced motion (no walk-in, no animation) and day or night from the device.
