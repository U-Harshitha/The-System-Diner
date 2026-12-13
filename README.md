# The System Diner

A small Irani café whose kitchen is a working systems diagram. The waiter is a load balancer,
the ticket rail is a message queue, the pantry is the database. Tap anything to see it
"In the kitchen" and "In the cloud", place an order and follow it end to end, or start rush hour
and watch the kitchen autoscale.

![The café on desktop](docs/screenshots/desktop-waiter.png)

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
| The café drawing (isometric SVG, built in code) | `src/lib/scene.js` |
| Colours: day (Irani café) and dark mode (Night service) | `src/lib/themes.js` |
| The page | `src/pages/index.astro` |
| Behaviour: cards, order, rush hour, tilt | `src/scripts/cafe.js` |
| Styles | `src/styles/cafe.css` |
| The three mood mockups (`node mockups/build.mjs`) | `mockups/` |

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

- No images and no runtime libraries: the café is SVG generated at build time.
- About 38 KB gzipped of HTML for both palettes and the whole menu, plus 5 KB of script and the three font families.
- Works without JavaScript: the chalkboard menu explains every concept.
- Honours reduced motion (no tilt, no animation) and dark mode.
