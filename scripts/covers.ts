// Asks Spotify's public oEmbed for the cover of every album played, newest first, slowly.
//   node scripts/covers.ts        goes on where it stopped; writes .import/covers.json
// Stops at the first refusal. Run scripts/import.ts afterwards.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { coverOf, fromListen, type RawListen } from '../src/sources/music.ts';

const FILE = join(import.meta.dirname, '../.import/covers.json');
const covers: Record<string, string> = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {};
const listens = readFileSync(join(import.meta.dirname, '../.import/listenbrainz.jsonl'), 'utf8')
  .split('\n').filter(Boolean).map((l) => fromListen(JSON.parse(l) as RawListen)).sort((a, b) => b.at - a.at);
const todo = [...new Set(listens.map((l) => l.album))].filter((a): a is string => !!a && !(a in covers));
const keep = () => { writeFileSync(`${FILE}.new`, JSON.stringify(covers)); renameSync(`${FILE}.new`, FILE); };
console.log('to ask', todo.length);
let odd = 0;
for (const [i, album] of todo.entries()) {
  try {
    covers[album] = await coverOf(album);
    odd = 0;
  } catch (error) {
    const note = String(error);
    console.log(album, note);
    if (note.includes('HTTP 404')) covers[album] = '';
    else if (note.includes('HTTP 429') || note.includes('HTTP 403') || ++odd > 3) break;
  }
  if (i % 20 === 19) { keep(); console.log(i + 1); }
  await new Promise((done) => setTimeout(done, 1500 + Math.random() * 1000));
}
keep();
console.log('have', Object.keys(covers).length, 'without a picture', Object.values(covers).filter((c) => !c).length);
