import { decode } from '../text.ts';

export const esc = (s: string | number) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export const OUT = 'target="_blank" rel="noopener"';
export const plural = (n: number, w: string) => `${n.toLocaleString('en')} ${w}${n === 1 ? '' : 's'}`;
export const hostOf = (url: string) => (URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, '') : url);

type Emoji = Record<string, string> | undefined;
const web = (url: string) => /^https?:\/\//.test(url);
export const emojis = (html: string, emoji: Emoji) =>
  !emoji ? html : html.replace(/:(\w+):/g, (all, name: string) =>
    emoji[name] ? `<img class="x-emoji" src="${esc(emoji[name])}" alt="${all}" title="${all}" loading="lazy">` : all);

const link = (url: string) => {
  let label = url;
  try { label = decodeURI(url); } catch { /* keep the address as it is */ }
  label = label.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
  return `<a href="${esc(url)}" ${OUT}>${esc(label.length > 48 ? label.slice(0, 47) + '…' : label)}</a>`;
};
/** Splits text at its addresses. What closes a sentence is not part of the address. */
function linked(text: string, rest: (s: string) => string): string {
  let out = '';
  let from = 0;
  for (const m of text.matchAll(/https?:\/\/[^\s<>"“”「」（）《》【】，。、；！？]+/g)) {
    let url = m[0].replace(/[.,;:!?'*]+$/, '');
    if (url.endsWith(')') && !url.includes('(')) url = url.slice(0, -1);
    out += rest(text.slice(from, m.index)) + link(url);
    from = m.index + url.length;
  }
  return out + rest(text.slice(from));
}

/** Text as it was posted: addresses, custom emoji, and >!spoilers!<, which stay covered until pressed. */
export function plainHtml(text: string, emoji?: Emoji): string {
  const inline = (s: string) => linked(s, (t) => emojis(esc(t), emoji)).replaceAll('\n', '<br>');
  const spoil = (s: string) =>
    s.split(/>!([\s\S]*?)!</).map((t, i) => (i % 2 ? `<span class="x-spoil" role="button" tabindex="0" aria-label="Spoiler. Press to show"><span>${inline(t)}</span></span>` : inline(t))).join('');
  // A spoiler may run over several paragraphs, so covers come first.
  return spoil(text).split('<br><br>').map((p) => `<p>${p}</p>`).join('');
}

const KEEP = new Map(Object.entries({
  p: 'p', strong: 'strong', b: 'strong', em: 'em', i: 'em', u: 'u', del: 's', s: 's', sub: 'sub', sup: 'sup', code: 'code', pre: 'pre',
  blockquote: 'blockquote', ul: 'ul', ol: 'ol', li: 'li', h1: 'h4', h2: 'h4', h3: 'h4', h4: 'h4', h5: 'h4', h6: 'h4',
}));
/** Formatted text from a source. Written anew from a short list of tags; no attribute gets through but a link's address. */
export function richHtml(html: string, emoji?: Emoji): string {
  const open: string[] = [];
  let out = '';
  for (const [piece] of html.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '').matchAll(/<\/?[a-z][^>]*>|[^<]+|</gi)) {
    const m = /^<(\/?)([a-z][a-z0-9]*)\b([^>]*)>$/i.exec(piece);
    if (!m) { out += open.includes('code') || open.includes('pre') ? esc(decode(piece)) : emojis(esc(decode(piece)), emoji); continue; }
    const name = m[2]!.toLowerCase();
    if (name === 'br' || name === 'hr') { out += `<${name}>`; continue; }
    const tag = name === 'a' ? 'a' : KEEP.get(name);
    if (!tag) continue;
    if (!m[1]) {
      const href = tag === 'a' ? decode(/\bhref\s*=\s*"([^"]*)"/i.exec(m[3]!)?.[1] ?? '') : '';
      if (tag === 'a' && !web(href)) continue;
      open.push(tag);
      out += tag === 'a' ? `<a href="${esc(href)}" ${OUT}>` : tag === 'code' ? '<code class="lok-code">' : `<${tag}>`;
    } else if (open.includes(tag)) {
      // Closes what was left open inside, too
      for (let t = open.pop(); ; t = open.pop()) { out += `</${t}>`; if (t === tag) break; }
    }
  }
  return out + open.reverse().map((t) => `</${t}>`).join('');
}

/** The Markdown that the journal and the reviews use. Everything else stays text. */
export function mdHtml(source: string): string {
  const inline = (s: string): string => {
    const kept: string[] = [];
    const keep = (html: string) => `\u0000${kept.push(html) - 1}\u0000`;
    const marks = (t: string) => esc(t)
      .replace(/(?<!\*)\*\*([^\s*](?:[^*]*[^\s*])?)\*\*(?!\*)/g, '<strong>$1</strong>')
      .replace(/(^|[^*\w])\*([^\s*](?:[^*\n]*[^\s*])?)\*(?![*\w])/g, '$1<em>$2</em>')
      .replace(/(^|[^\w])_(\S(?:[^_\n]*\S)?)_(?!\w)/g, '$1<em>$2</em>');
    const held = s
      .replace(/`([^`]+)`/g, (_, code: string) => keep(`<code class="lok-code">${esc(code)}</code>`))
      .replace(/!?\[([^\]]*)\]\((\S+?)(?:\s+"[^"]*")?\)/g, (all, label: string, url: string) =>
        web(url) ? keep(`<a href="${esc(url)}" ${OUT}>${marks(label || hostOf(url))}</a>`) : all)
      .replace(/<(https?:\/\/[^>\s]+)>/g, (_, url: string) => keep(link(url)));
    return linked(held, marks).replace(/\u0000(\d+)\u0000/g, (_, i: string) => kept[Number(i)]!).replaceAll('\n', '<br>');
  };
  const out: string[] = [];
  let kind = '';
  let lines: string[] = [];
  const flush = () => {
    if (lines.length) {
      if (kind === 'ul' || kind === 'ol') out.push(`<${kind}>${lines.map((l) => `<li>${inline(l)}</li>`).join('')}</${kind}>`);
      else if (kind === 'quote') out.push(`<blockquote>${mdHtml(lines.join('\n'))}</blockquote>`);
      else out.push(`<p>${inline(lines.join('\n'))}</p>`);
    }
    lines = [];
    kind = '';
  };
  const add = (k: string, line: string) => { if (kind !== k) flush(); kind = k; lines.push(line); };
  for (const line of source.replaceAll('\r', '').split('\n')) {
    const m = /^(#{1,6})\s+(.*)$/.exec(line);
    if (!line.trim()) flush();
    else if (m) { flush(); out.push(`<h4>${inline(m[2]!)}</h4>`); }
    else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { flush(); out.push('<hr>'); }
    else if (/^>/.test(line)) add('quote', line.replace(/^>\s?/, ''));
    else if (/^\s*[-*+]\s+/.test(line)) add('ul', line.replace(/^\s*[-*+]\s+/, ''));
    else if (/^\s*\d+[.)]\s+/.test(line)) add('ol', line.replace(/^\s*\d+[.)]\s+/, ''));
    else if (kind === 'ul' || kind === 'ol' || kind === 'quote') lines[lines.length - 1] += '\n' + line.trim();
    else add('p', line);
  }
  flush();
  return out.join('');
}

/** One line without any marks. */
export const flat = (s: string) =>
  s.replace(/>![\s\S]*?!</g, '[spoiler]').replace(/!?\[([^\]]*)\]\(\S+?\)/g, '$1').replace(/^\s*(#{1,6}|>|[-*+])\s+/gm, '').replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim();
export const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
/** The one of an emoji that does not move, where the server keeps one: a list full of moving ones is never at rest. */
const still = (html: string) => html.replace(/(\/emoji\/)original(\/\w+)\.(?:apng|gif)"/g, '$1static$2.png"');
export const briefHtml = (s: string, emoji?: Emoji) => still(emojis(esc(cut(flat(s), 160)), emoji));
