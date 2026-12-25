// The database from the command line, for the scripts here: the local one, or with --remote the real one.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { DATABASE } from '../database.ts';

const root = join(import.meta.dirname, '..');
const where = process.argv.includes('--remote') ? [] : ['--local'];
const cf = (...args: string[]) => execFileSync(join(root, 'node_modules/.bin/cf'), ['d1', ...args, ...where, '--quiet'], { cwd: root, encoding: 'utf8', maxBuffer: 1e8 });

export const migrate = () => cf('migrations', 'apply', DATABASE);
export const batch = (statements: { sql: string }[]) => cf('raw', DATABASE, '--batch', JSON.stringify(statements));

/** Runs one statement, or several of which the last gives the rows. */
export function run(sql: string): Record<string, unknown>[] {
  const { columns, rows } = (JSON.parse(cf('raw', DATABASE, '--sql', sql)) as { results: { columns: string[]; rows: unknown[][] } }[])[0]!.results;
  return rows.map((row) => Object.fromEntries(columns.map((c, i) => [c, row[i]])));
}

/** A value as SQL text. */
export const quote = (v: string | number | null) => (v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${v.replaceAll("'", "''")}'`);
