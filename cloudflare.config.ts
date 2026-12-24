import { bindings, defineConfig, triggers } from 'cf/config';
import * as entrypoint from './src/worker.ts' with { type: 'cf-worker' };

export default defineConfig({
  worker: {
    name: 'exst',
    entrypoint,
    compatibilityDate: '2026-12-01',
    env: {
      // Stands in until the real database exists; a deploy fails on purpose before that.
      DB: bindings.d1({ id: '00000000-0000-4000-8000-000000000000' }),
      FEDI_ACCESS_TOKEN: bindings.secret(),
      NEODB_ACCESS_TOKEN: bindings.secret(),
      ARENA_ACCESS_TOKEN: bindings.secret(),
    },
    triggers: [triggers.scheduled({ schedule: '*/2 * * * *' })],
    observability: { enabled: true },
  },
});
