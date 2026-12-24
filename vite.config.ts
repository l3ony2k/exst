import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [cloudflare()],
  environments: { client: { build: { rollupOptions: { input: ['thread.html', 'grid.html', 'tape.html'] } } } },
});
