import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig, type Plugin } from 'vite';
import { onlyUsed } from './scripts/used-css.ts';

/** The two fonts every page starts with are asked for at once, not after the stylesheet has been read. */
const firstFonts = (): Plugin => ({
  name: 'first-fonts',
  transformIndexHtml: {
    order: 'post',
    handler: (_html, { bundle = {} }) =>
      Object.keys(bundle).filter((file) => /IoskeleyMono-(Regular|SemiBold)-[\w-]{8}\.woff2$/.test(file)).map((file) => ({
        tag: 'link',
        attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: true, href: `/${file}` },
        injectTo: 'head-prepend' as const,
      })),
  },
});

export default defineConfig({
  // Tells one build from another: see keyOf in src/worker.ts
  define: { 'import.meta.env.BUILD': JSON.stringify(Date.now().toString(36)) },
  plugins: [cloudflare(), firstFonts()],
  css: { postcss: { plugins: [onlyUsed()] } },
  environments: { client: { build: { rollupOptions: { input: ['thread.html', 'grid.html', 'tape.html'] } } } },
});
