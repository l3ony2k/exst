// About: five tabs. All that they say is here, apart from the numbers under Status.
import type { Overview, SourceId } from '../types.ts';
import { perYear } from './calendar.ts';
import { CROSS, KEYS, mark, SRC } from './render.ts';
import { parts, toNum } from '../days.ts';
import { esc, OUT } from './text.ts';

declare global {
  interface ImportMetaEnv { DEV: boolean }
  interface ImportMeta { readonly env: ImportMetaEnv }
}

/**
 * The tabs whose words lok has not written yet. They are marked as drafts while developing, and
 * `npm run deploy` refuses to run as long as one is named here. Take a name out once the words are lok's own.
 */
export const DRAFTS: readonly Tab[] = ['this', 'me', 'projects'];

/** One paragraph each, as HTML. The first is set larger. */
const THIS = [
  'This is <i>exist</i> with the i missing. Only its dot is left.',
  'It gathers what I leave around the web, one day at a time, and that is how the i gets filled in.',
];

/** From lok.computer, where lok wrote it. */
const ME = [
  "Hello there, and welcome! I'm Leon / Lok, a curious soul who finds joy in exploring every corner of the web. I'm not a designer or developer, I just love creating and tinkering digital / physical things.",
];

/** 88 by 31 each: where it goes, its picture, which has a `-light` one beside it, and what it says. */
const PLACES = [
  ['mailto:i@ex.st', '/email-88x31', 'Write to i@ex.st'],
  ['https://lok.computer', '/lok-computer-88x31', 'lok.computer'],
  ['https://l3on.site', '/l3on-site-88x31', 'l3on.site'],
] as const;

/** The words are from lok.computer too. Pictures are 520 by 292, in public/projects. */
const PROJECTS = [
  { name: 'lok.computer', pic: 'computer', site: 'https://lok.computer', repo: 'lok-computer', say: 'A mini desktop-like environment with modular apps including are.na browser, weather app, and more.' },
  { name: 'are.na blocks canvas', pic: 'canvas', site: 'https://abc.lok.computer', repo: 'are.na-blocks-canvas', say: 'A visual tool for exploring are.na blocks in a canvas interface. Allows you to interact with are.na blocks in a more spatial and intuitive way.' },
  { name: 'are.na blocks new tab', pic: 'new-tab', site: 'https://abnt.lok.computer', repo: 'are.na-blocks-new-tab', say: 'A minimalist extension that replaces the new tab page with curated Are.na blocks using your favorite channels and custom settings.' },
  { name: 'are.na blocks feed', pic: 'feed', site: 'https://journal.lok.computer', repo: 'are.na-blocks-feed', say: 'A minimalist thoughts feed that displays blocks from your Are.na channel, heavily inspired by thoughts.page.' },
];

/** Every badge there is to take. The first of each is the one About itself shows. */
const BUTTONS = [
  { name: 'ex.st', to: 'https://ex.st', file: '88x31', kinds: ['', 'grid', 'tape', 'cat'] },
  { name: 'i@ex.st', to: 'mailto:i@ex.st', file: 'email-88x31', kinds: ['', 'dots', 'cat'] },
];

/** On a phone what is in the <span> is left out: the title says it already. */
const TABS = { this: '<span>About </span>this', me: '<span>About </span>me', projects: 'Projects', buttons: 'Buttons', status: 'Status' };
type Tab = keyof typeof TABS;

const says = (all: string[]) => `<div class="x-say">${all.map((p) => `<p>${p}</p>`).join('')}</div>`;

/** Both pictures are named, and only the one that is shown is fetched. */
const badges = `<div class="x-badges">${PLACES.map(([to, src, name]) =>
  `<a href="${esc(to)}"${to.startsWith('http') ? ` ${OUT}` : ''} aria-label="${esc(name)}">${['', '-light'].map((end) => `<img class="on${end || '-dark'}" src="${src}${end}.gif" width="88" height="31" alt="" loading="lazy">`).join('')}</a>`).join('')}</div>`;

const projects = `<ul class="x-projects">${PROJECTS.map((p) =>
  `<li><img src="/projects/${p.pic}.webp" width="520" height="292" alt="" loading="lazy"><div><h3>${p.name}</h3><p>${p.say}</p><span class="lok-join"><a class="lok-btn" href="${p.site}" ${OUT}>Visit</a><a class="lok-btn" href="https://github.com/l3ony2k/${p.repo}" ${OUT}>Code</a></span></div></li>`).join('')}</ul>`;

const buttons = `<div class="x-take"><span class="lok-seg" role="radiogroup" aria-label="What to copy"><label><input type="radio" name="take" value="html" checked><span>HTML</span></label><label><input type="radio" name="take" value="link"><span>Image link</span></label></span>
${BUTTONS.map((b) => `<h3>${b.name}</h3><ul>${b.kinds.flatMap((k) => ['', 'light'].map((l) => {
  const file = `${[b.file, k, l].filter(Boolean).join('-')}.gif`;
  return `<li><img src="/${file}" width="88" height="31" alt="${esc([b.name, k, l || 'dark'].filter(Boolean).join(', '))}" loading="lazy"><button class="lok-btn" type="button" data-take="${file}" data-to="${b.to}" data-name="${b.name}">Copy</button></li>`;
})).join('')}</ul>`).join('')}</div>`;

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
  return `<div class="x-facts">${fact('Traces', total.toLocaleString('en'))}${fact('Active days', days.toLocaleString('en'))}${fact('Since', o.start)}</div>
<div class="x-places" style="--y:${to - from + 1}"><p aria-hidden="true"><span></span><span>Source</span><span class="x-span"><span>${from}</span><span>${to}</span></span><span>Traces</span><span>Checked</span></p><ul>${KEYS.map((k) =>
  `<li><a href="${SRC[k].url}" ${OUT}>${mark(k)}<span class="x-name">${SRC[k].name}<small>${SRC[k].place}</small></span><span class="x-years" aria-hidden="true">${years(k)}</span><span class="x-sum">${each(k).toLocaleString('en')}</span><small${o.checked[k] ? ` data-checked="${o.checked[k]}"` : ''}></small></a></li>`).join('')}</ul></div>`;
}

/** The first year and the last. */
function span(o: Overview, all: Map<SourceId, Map<number, number>>): [number, number] {
  const last = KEYS.reduce((d, k) => Math.max(d, [...all.get(k)!.keys()].at(-1) ?? 0), 0);
  return [parts(toNum(o.start)).y, parts(last).y];
}

export function about(brand: string, o: Overview, all: Map<SourceId, Map<number, number>>, total: number, each: (s: SourceId) => number): string {
  const inside: Record<Tab, string> = {
    this: `<div class="x-big">${brand}</div>${says(THIS)}`,
    me: says(ME) + badges,
    projects,
    buttons,
    status: status(o, all, total, each),
  };
  const names = Object.keys(TABS) as Tab[];
  const draft = (t: Tab) => (import.meta.env.DEV && DRAFTS.includes(t) ? '<p class="x-draft">Draft. lok has to write this before it goes live.</p>' : '');
  return `<dialog class="lok-dialog x-about" id="about" aria-labelledby="about-t"><h2 class="lok-window-title"><span class="lok-cut" id="about-t">About</span><button class="lok-btn lok-btn-icon" data-close aria-label="Close">${CROSS}</button></h2>
<div class="lok-tabs" role="tablist" aria-label="About">${names.map((t, i) => `<button class="lok-tab" type="button" role="tab" id="tab-${t}" aria-controls="about-${t}" aria-selected="${!i}"${i ? ' tabindex="-1"' : ''}>${TABS[t]}</button>`).join('')}</div>
${names.map((t, i) => `<div class="x-room" role="tabpanel" id="about-${t}" aria-labelledby="tab-${t}" tabindex="0"${i ? ' hidden' : ''}>${draft(t)}${inside[t]}</div>`).join('\n')}</dialog>`;
}
