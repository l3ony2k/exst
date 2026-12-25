// Runs before a deploy: words that lok has not written, or read and taken as their own, do not go live.
import { readFileSync } from 'node:fs';

const file = 'src/view/about.ts';
const line = /DRAFTS[^=]*=\s*\[([^\]]*)\]/.exec(readFileSync(file, 'utf8'));
if (!line || line[1]!.trim()) {
  console.error(`\nNot deployed. These tabs of About are still drafts: ${line?.[1] ?? 'unknown'}\nWrite them in ${file}, then take their names out of DRAFTS there.\n`);
  process.exit(1);
}
