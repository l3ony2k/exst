// lok-design-system comes whole, some hundred and fifty components, and this site uses about twenty.
// This drops the rules for the others from what is built, so that the files in src/client/lok stay as they came.
import { globSync, readFileSync } from 'node:fs';
import type { Plugin } from 'postcss';

/** Splits at the commas, or spaces, that are outside every bracket. */
function parts(text: string, at: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(' || text[i] === '[') depth++;
    else if (text[i] === ')' || text[i] === ']') depth--;
    else if (text[i] === at && !depth) { out.push(text.slice(from, i)); from = i + 1; }
  }
  return [...out, text.slice(from)];
}

/** Whether a selector can match anything, when only the classes in `used` are ever written. */
export function canMatch(selector: string, used: ReadonlySet<string>): boolean {
  let outside = '';
  for (let i = 0; i < selector.length; i++) {
    const open = /^:(is|where|has|not)\(/.exec(selector.slice(i));
    if (!open) { outside += selector[i]; continue; }
    let end = i + open[0].length;
    for (let depth = 1; depth; end++) depth += selector[end] === '(' ? 1 : selector[end] === ')' ? -1 : 0;
    const inside = selector.slice(i + open[0].length, end - 1);
    // One of the choices has to be possible; what something is not never stands in the way
    if (open[1] !== 'not' && !parts(inside, ',').some((s) => canMatch(s, used))) return false;
    i = end - 1;
  }
  return [...outside.matchAll(/\.(lok-[\w-]+)/g)].every(([, name]) => used.has(name!));
}

/** Every lok class that is written anywhere in the site's own code. */
export function usedIn(files: string[]): Set<string> {
  const used = new Set<string>();
  for (const file of files) for (const [name] of readFileSync(file, 'utf8').matchAll(/\blok-[\w-]+/g)) used.add(name);
  return used;
}

export function onlyUsed(): Plugin {
  let used = new Set<string>();
  return {
    postcssPlugin: 'only-used-lok',
    Once() { used = usedIn(globSync(['src/**/*.ts', '*.html'], { exclude: ['src/client/lok/**'] })); },
    Rule(rule) {
      if (!rule.selector.includes('.lok-')) return;
      const keep = rule.selectors.filter((s) => canMatch(s, used));
      if (!keep.length) rule.remove();
      else if (keep.length < rule.selectors.length) rule.selectors = keep;
      // "Anything after anything" makes the browser look at all that follows whenever anything is put in, anywhere on
      // the page: thousands of elements. This says the same, with the same weight, without that.
      if (rule.selector.includes('>*+*')) rule.selector = rule.selector.replaceAll('>*+*', '>:where(:not(:first-child))');
    },
    AtRuleExit(at) { if (at.nodes && !at.nodes.length) at.remove(); },
  };
}
