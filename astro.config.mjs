import { defineConfig } from 'astro/config';

// The café lives under /system-cafe so the portfolio can serve it at the same path
// (a Vercel rewrite, like /maze and /hangman). The build goes into dist/system-cafe,
// so the static host serves it at that path too.
export default defineConfig({
  site: process.env.SITE_URL || 'https://the-system-diner.onrender.com',
  base: '/system-cafe',
  outDir: './dist/system-cafe',
  trailingSlash: 'ignore',
  build: { inlineStylesheets: 'always', assets: '_astro' },
  compressHTML: true,
});
