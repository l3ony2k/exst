// Draws public/og.png: the tape as a skeleton, in the way of the picture l3on.site has.
//   node scripts/og.mjs     (needs ImageMagick)
import { spawnSync } from 'node:child_process';

const W = 1200, H = 630, AXIS = 330;
const [BG, BAR, CARD, FILL, LINE, DIM, TEXT] = ['#111', '#1a1a1a', '#1e1e1e', '#333', '#555', '#666', '#ddd'];
const out = [];
const rect = (x, y, w, h, fill) => out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`);
const box = (x, y, w, h, fill) => { rect(x, y, w, h, LINE); rect(x + 3, y + 3, w - 6, h - 6, fill); };

rect(0, 0, W, H, BG);
for (let x = 20; x < W; x += 40) for (let y = 110; y < 520; y += 40) rect(x - 1, y - 1, 3, 3, FILL);

// What stands on the line: [its moment, its left side, its row (above: 1, 2; below: -1), lines of text, a picture]
const CARDS = [
  [96, 36, 2, 2, 1], [330, 330, 2, 3, 0], [690, 624, 2, 2, 1], [952, 918, 2, 3, 0],
  [200, 132, 1, 3, 0], [470, 470, 1, 2, 1], [800, 764, 1, 3, 0], [1080, 1058, 1, 2, 0],
  [60, -120, -1, 2, 0], [262, 232, -1, 2, 1], [610, 570, -1, 3, 0], [896, 896, -1, 2, 1],
];
const CW = 270, CH = 84;
const top = (row) => (row > 0 ? AXIS - 38 - CH - (row - 1) * (CH + 14) : AXIS + 38);
for (const [m, l, row] of CARDS) {
  const end = row > 0 ? top(row) + CH : top(row);
  out.push(`<path d="M${m} ${AXIS}V${AXIS + (row > 0 ? -14 : 14)}L${l + 1} ${end}" fill="none" stroke="${LINE}" stroke-width="3"/>`);
}
for (const [, l, row, lines, picture] of CARDS) {
  const y = top(row);
  box(l, y, CW, CH, CARD);
  const w = CW - 32 - (picture ? 84 : 0);
  rect(l + 16, y + 15, Math.round(w * 0.45), 7, DIM);
  for (let i = 0; i < lines; i++) rect(l + 16, y + 33 + i * 14, i === lines - 1 ? Math.round(w * 0.6) : w, 8, TEXT);
  if (picture) { rect(l + CW - 84, y, 3, CH, LINE); rect(l + CW - 81, y + 3, 78, CH - 6, FILL); }
}
// The line, and the music under every day
[3, 9, 5, 0, 14, 22, 8, 4, 0, 11, 18, 26, 7, 3, 12, 5, 0, 9, 20, 13, 6, 4, 16, 24, 10, 0, 7, 5].forEach((n, i) => n && rect(12 + i * 43, AXIS - n, 25, n * 2, LINE));
rect(0, AXIS - 1, W, 3, LINE);

// The bars. The name is the only thing that can be read.
rect(0, 0, W, 90, BAR); rect(0, 90, W, 3, LINE);
const letters = { // six rows, as on the badge
  e: ['.####.', '##..##', '######', '##....', '##....', '.#####'], x: ['##..##', '##..##', '.####.', '.####.', '##..##', '##..##'],
  s: ['.####', '#....', '.###.', '....#', '....#', '####.'], t: ['#...', '#...', '####', '#...', '#...', '#...', '.###'],
};
const P = 6;
let x = 24;
const write = (rows) => { rows.forEach((r, j) => [...r].forEach((c, i) => c === '#' && rect(x + i * P, 66 - (rows.length - j) * P, P, P, TEXT))); x += (rows[0].length + 1) * P; };
write(letters.e); write(letters.x); x += P;
rect(x, 66 - 2 * P, 2 * P, 2 * P, '#808080'); x += 4 * P;
write(letters.s); write(letters.t);
rect(x + 24, 33, 130, 10, DIM); rect(x + 24, 53, 90, 10, DIM);
for (const [i, l] of [762, 906, 1050].entries()) box(l, 16, 130, 58, i === 2 ? LINE : FILL);

rect(0, 474, W, 3, LINE); rect(0, 477, W, 63, BG);
[2, 4, 3, 0, 0, 5, 3, 8, 6, 9, 4, 0, 3, 22, 26, 31, 24, 28, 36, 30, 22, 27, 34, 40, 31, 26, 37, 42, 33, 29, 38, 44, 35, 27, 32, 41, 36, 30, 39, 46, 34, 40, 45, 37].forEach((n, i) => rect(10 + i * 27, 538 - n, 23, n, LINE));
rect(1096, 480, 96, 58, TEXT); rect(1099, 483, 90, 52, '#2b2b2b');
rect(1117, 498, 23, 37, '#888'); rect(1144, 492, 23, 43, '#888');
rect(0, 540, W, 90, BAR); rect(0, 540, W, 3, LINE);
box(24, 557, 150, 58, FILL); box(1118, 557, 58, 58, FILL);

const r = spawnSync('magick', ['svg:-', '-define', 'png:compression-level=9', '-strip', '+dither', '-colors', '16', '-depth', '8', '-define', 'png:color-type=0', '-define', 'png:bit-depth=8', new URL('../public/og.png', import.meta.url).pathname], {
  input: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" shape-rendering="crispEdges">${out.join('')}</svg>`, stdio: ['pipe', 'inherit', 'inherit'],
});
process.exit(r.status ?? 1);
