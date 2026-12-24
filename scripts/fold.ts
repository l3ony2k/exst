// Folds entries, so that they open only on request. Takes entry ids or their addresses.
//   node scripts/fold.ts <id or url>... --note "Spoilers"   fold, with these words (optional)
//   node scripts/fold.ts <id or url>... --open              keep open, whatever the source says
//   node scripts/fold.ts <id or url>... --reset             forget the choice
//   node scripts/fold.ts                                    list the choices
// Works on the local database.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { foldSql } from '../src/store.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { note: { type: 'string' }, open: { type: 'boolean' }, reset: { type: 'boolean' } },
});
const root = join(import.meta.dirname, '..');
const text = (v: string | null) => (v === null ? 'NULL' : `'${v.replaceAll("'", "''")}'`);
const run = (sql: string) => {
  const out = execFileSync(join(root, 'node_modules/.bin/cf'), ['d1', 'raw', '00000000-0000-4000-8000-000000000000', '--local', '--quiet', '--sql', sql], { cwd: root, encoding: 'utf8' });
  const { columns, rows } = (JSON.parse(out) as { results: { columns: string[]; rows: unknown[][] } }[])[0]!.results;
  return rows.map((row) => Object.fromEntries(columns.map((c, i) => [c, row[i]])));
};
if (positionals.length) {
  const found = run(`SELECT id, body ->> 'url' AS url FROM entries WHERE id IN (${positionals.map(text)}) OR body ->> 'url' IN (${positionals.map(text)})`);
  const lost = positionals.filter((p) => !found.some((f) => f.id === p || f.url === p));
  if (lost.length) throw new Error(`not found: ${lost.join(', ')}`);
  const choice = values.reset ? null : { folded: !values.open, note: values.note };
  run(foldSql(found.map((f) => f.id as string), choice, Date.now(), text));
}
console.table(run('SELECT id, folded, note FROM folds ORDER BY id'));
