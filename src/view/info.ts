// Info: four tabs. All that they say is here, apart from the numbers under Status.
import type { Overview, SourceId } from '../types.ts';
import { perYear } from './calendar.ts';
import { CROSS, KEYS, mark, SRC } from './render.ts';
import { parts, toNum } from '../days.ts';
import { TAKE } from './take.ts';
import { esc, OUT } from './text.ts';

declare global {
  interface ImportMetaEnv { DEV: boolean; BUILD: string }
  interface ImportMeta { readonly env: ImportMetaEnv }
}

/**
 * The tabs whose words lok has not written yet. They are marked as drafts while developing, and
 * `npm run deploy` refuses to run as long as one is named here. Take a name out once the words are lok's own.
 */
export const DRAFTS: readonly Tab[] = [];

/** One paragraph each, as HTML. */
const ABOUT = [
  "hi, i'm lok (or leon). i love wandering around the web and tinkering with things, digital or physical. along the way i've left bits of myself everywhere: posts, songs, movies, half-formed thoughts. i'm a bit sentimental about all of it, so i built this place to keep them together.",
];

/** 88 by 31 each: where it goes, its picture, which has a `-light` one beside it, and what it says. */
const PLACES = [
  ['mailto:i@ex.st', '/badges/email', 'Write to i@ex.st'],
  ['https://lok.computer', '/badges/lok-computer', 'lok.computer'],
  ['https://l3on.site', '/badges/l3on-site', 'l3on.site'],
] as const;

/** The words are from lok.computer. Pictures are 520 by 292, in public/projects. */
const PROJECTS = [
  { name: 'lok.computer', pic: 'computer', site: 'https://lok.computer', repo: 'lok-computer', say: 'A mini desktop-like environment with modular apps including are.na browser, weather app, and more.' },
  { name: 'are.na blocks canvas', pic: 'canvas', site: 'https://abc.lok.computer', repo: 'are.na-blocks-canvas', say: 'A visual tool for exploring are.na blocks in a canvas interface. Allows you to interact with are.na blocks in a more spatial and intuitive way.' },
  { name: 'are.na blocks new tab', pic: 'new-tab', site: 'https://abnt.lok.computer', repo: 'are.na-blocks-new-tab', say: 'A minimalist extension that replaces the new tab page with curated Are.na blocks using your favorite channels and custom settings.' },
  { name: 'are.na blocks feed', pic: 'feed', site: 'https://journal.lok.computer', repo: 'are.na-blocks-feed', say: 'A minimalist thoughts feed that displays blocks from your Are.na channel, heavily inspired by thoughts.page.' },
];

/** The badges to take, each also in light. The first is the default, then one for every view, then the cat. */
const BUTTONS = ['88x31', '88x31-thread', '88x31-grid', '88x31-tape', '88x31-cat'];

const TABS = { about: 'About', projects: 'Projects', buttons: 'Buttons', status: 'Status' };
type Tab = keyof typeof TABS;

/** Both pictures are named, and only the one that is shown is fetched. */
const badge = (src: string) => ['', '-light'].map((end) => `<img class="on${end || '-dark'}" src="${src}${end}.gif" width="88" height="31" alt="" loading="lazy">`).join('');
/** This site's own comes first: the one that looks like the view it is on. It leads to all of them. */
const badges = (here: string) => `<div class="x-badges"><button type="button" data-tab="buttons" aria-label="Buttons of ex.st">${badge(`/88x31-${here}`)}</button>${PLACES.map(([to, src, name]) =>
  `<a href="${esc(to)}"${to.startsWith('http') ? ` ${OUT}` : ''} aria-label="${esc(name)}">${badge(src)}</a>`).join('')}</div>`;

const projects = `<ul class="x-projects">${PROJECTS.map((p) =>
  `<li><img src="/projects/${p.pic}.webp" width="520" height="292" alt="" loading="lazy"><div><h3>${p.name}</h3><p>${p.say}</p><span class="lok-join"><a class="lok-btn" href="${p.site}" ${OUT}>Visit</a><a class="lok-btn" href="https://github.com/l3ony2k/${p.repo}" ${OUT}>Code</a></span></div></li>`).join('')}</ul>`;

const buttons = `<div class="x-take"><span class="lok-seg" role="radiogroup" aria-label="What to copy"><label><input type="radio" name="take" value="html" checked><span>HTML</span></label><label><input type="radio" name="take" value="link"><span>Image link</span></label></span>
<ul>${BUTTONS.flatMap((b) => [b, `${b}-light`]).map((b) =>
  `<li><img src="/${b}.gif" width="88" height="31" alt="${b}" loading="lazy"><code tabindex="0" data-file="${b}.gif">${esc(TAKE.html(`${b}.gif`))}</code><button class="lok-btn" type="button" data-take>Copy</button></li>`).join('')}</ul></div>`;

/** Every source with its years: a square for each, as large as the year was full. */
function status(o: Overview, all: Map<SourceId, Map<number, number>>, total: number, each: (s: SourceId) => number) {
  const [from, to] = span(o, all);
  const years = (k: SourceId) => {
    const n = perYear(k, all.get(k)!, from, to);
    const max = Math.max(...n);
    return n.map((v) => `<i${v ? ` style="--z:${3 + Math.round(7 * Math.sqrt(v / max))}px"` : ''}></i>`).join('');
  };
  const days = new Set(KEYS.flatMap((k) => [...all.get(k)!.keys()])).size;
  const fact = (name: string, n: string) => `<div class="lok-stat"><small>${name}</small><strong>${n}</strong></div>`;
  return `<div class="x-places" style="--y:${to - from + 1}"><p aria-hidden="true"><span></span><span>Source</span><span class="x-span"><span>${from}</span><span>${to}</span></span><span>Traces</span><span>Checked</span></p><ul>${KEYS.map((k) =>
  `<li><a href="${SRC[k].url}" ${OUT}>${mark(k)}<span class="x-name">${SRC[k].name}<small>${SRC[k].place}</small></span><span class="x-years" aria-hidden="true">${years(k)}</span><span class="x-sum">${each(k).toLocaleString('en')}</span><small${o.checked[k] ? ` data-checked="${o.checked[k]}"` : ''}></small></a></li>`).join('')}</ul></div>
<div class="x-facts">${fact('Traces', total.toLocaleString('en'))}${fact('Active days', days.toLocaleString('en'))}${fact('Since', o.start)}</div>`;
}

/** The first year and the last. */
function span(o: Overview, all: Map<SourceId, Map<number, number>>): [number, number] {
  const last = KEYS.reduce((d, k) => Math.max(d, [...all.get(k)!.keys()].at(-1) ?? 0), 0);
  return [parts(toNum(o.start)).y, parts(last).y];
}

export function info(here: string, brand: string, o: Overview, all: Map<SourceId, Map<number, number>>, total: number, each: (s: SourceId) => number): string {
  const inside: Record<Tab, string> = {
    about: `<div class="x-say">${ABOUT.map((p) => `<p>${p}</p>`).join('')}</div>${badges(here)}<div class="x-big">${brand}</div>`,
    projects,
    buttons,
    status: status(o, all, total, each),
  };
  const names = Object.keys(TABS) as Tab[];
  const draft = (t: Tab) => (import.meta.env.DEV && DRAFTS.includes(t) ? '<p class="x-draft">Draft. lok has to write this before it goes live.</p>' : '');
  return `<dialog class="lok-dialog x-info" id="info" aria-labelledby="info-t"><h2 class="lok-window-title"><span class="lok-cut" id="info-t">Info</span><button class="lok-btn lok-btn-icon" data-close aria-label="Close">${CROSS}</button></h2>
<div class="lok-tabs" role="tablist" aria-label="Info">${names.map((t, i) => `<button class="lok-tab" type="button" role="tab" id="tab-${t}" aria-controls="info-${t}" aria-selected="${!i}"${i ? ' tabindex="-1"' : ''}>${TABS[t]}</button>`).join('')}</div>
${names.map((t, i) => `<div class="x-room" role="tabpanel" id="info-${t}" aria-labelledby="tab-${t}" tabindex="0"${i ? ' hidden' : ''}>${draft(t)}${inside[t]}</div>`).join('\n')}</dialog>`;
}
