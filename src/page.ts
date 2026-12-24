import { dayOf, toNum } from './days.ts';
import { month, overview, toRows } from './store.ts';
import type { Row } from './types.ts';
import { blocks, unpack } from './view/calendar.ts';
import { frame, MARK, type View } from './view/frame.ts';
import { heroHtml, lineHtml } from './view/thread.ts';

/** Sets the chosen theme before anything is painted. Its hash is in the content security policy. */
export const THEME = "try{const t=localStorage['lok-theme'];if(t)document.documentElement.dataset.theme=t}catch{}";

/** The newest months come with the page until they hold this many lines. The browser asks for the others. */
const ENOUGH = 40;

/** Fills a template, `thread.html` and so on, with the frame, the overview and the newest months. */
export async function page(db: D1Database, view: View, template: string, now = Date.now()): Promise<string> {
  const o = await overview(db);
  const list = blocks(unpack(o), new Set());
  const rows: Record<string, Row[]> = {};
  const first = list.filter((_, i) => list.slice(0, i).reduce((n, b) => n + b.n, 0) < ENOUGH);
  await Promise.all(first.map(async (b) => { rows[b.key] = toRows(await month(db, b.key), b.key); }));
  const { top, bottom } = frame(view, o);
  const total = list.reduce((n, b) => n + b.n, 0);
  const slots: Record<string, string> = {
    theme: `<script>${THEME}</script>`,
    top,
    bottom,
    hero: `<h1>${MARK}</h1><p id="now">${heroHtml(rows[list[0]?.key ?? '']?.[0], total, o.start, toNum(dayOf(now)))}</p>`,
    line: view === 'thread' ? lineHtml(list, (b) => rows[b.key]) : '',
    data: `<script type="application/json" id="data">${JSON.stringify({ overview: o, rows }).replaceAll('<', '\\u003c')}</script>`,
  };
  return template.replace(/<!--(\w+)-->/g, (all, name: string) => slots[name] ?? all);
}
