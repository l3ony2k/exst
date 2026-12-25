// Folds entries, so that they open only on request. Takes entry ids or their addresses.
//   node scripts/fold.ts <id or url>... --note "Spoilers"   fold, with these words (optional)
//   node scripts/fold.ts <id or url>... --open              keep open, whatever the source says
//   node scripts/fold.ts <id or url>... --reset             forget the choice
//   node scripts/fold.ts                                    list the choices
// Works on the local database, or with --remote on the real one.
import { parseArgs } from 'node:util';
import { foldSql } from '../src/store.ts';
import { quote, run } from './d1.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { note: { type: 'string' }, open: { type: 'boolean' }, reset: { type: 'boolean' }, remote: { type: 'boolean' } },
});
if (positionals.length) {
  const found = run(`SELECT id, body ->> 'url' AS url FROM entries WHERE id IN (${positionals.map(quote)}) OR body ->> 'url' IN (${positionals.map(quote)})`);
  const lost = positionals.filter((p) => !found.some((f) => f.id === p || f.url === p));
  if (lost.length) throw new Error(`not found: ${lost.join(', ')}`);
  const choice = values.reset ? null : { folded: !values.open, note: values.note };
  run(foldSql(found.map((f) => f.id as string), choice, Date.now(), quote));
}
console.table(run('SELECT id, folded, note FROM folds ORDER BY id'));
