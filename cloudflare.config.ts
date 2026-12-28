import { bindings, defineConfig, triggers } from 'cf/config';
import { DATABASE } from './database.ts';
import * as entrypoint from './src/worker.ts' with { type: 'cf-worker' };

export default defineConfig({
  worker: {
    name: 'exst',
    entrypoint,
    domains: ['ex.st'],
    compatibilityDate: '2026-12-01',
    // Pages are filled in by the Worker; the files they name are served without it.
    assets: { htmlHandling: 'none', runWorkerFirst: ['/', '/thread', '/grid', '/tape', '/*.html', '/api/*'] },
    env: {
      ASSETS: bindings.assets(),
      DB: bindings.d1({ id: DATABASE }),
      FEDI_ACCESS_TOKEN: bindings.secret(),
      NEODB_ACCESS_TOKEN: bindings.secret(),
      ARENA_ACCESS_TOKEN: bindings.secret(),
    },
    triggers: [triggers.scheduled({ schedule: '*/2 * * * *' })],
    observability: { enabled: true },
  },
});
