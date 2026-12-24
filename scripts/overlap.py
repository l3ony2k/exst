"""Finds the same entry posted in more than one place. Reads .import/, prints a report."""
import collections, difflib, html, json, re, sys
from datetime import datetime
D = '.import/'
load = lambda n: list({json.dumps(x.get('id') or x['post']['uri']): x for x in map(json.loads, open(D + n + '.jsonl'))}.values())
ts = lambda s: datetime.fromisoformat(s.replace('Z', '+00:00'))
text = lambda h: html.unescape(re.sub(r'<[^>]+>', '', re.sub(r'<br\s*/?>|</p>', '\n', h)))
def norm(s):
    s = re.sub(r'https?://\S+|\b[\w.-]+\.\w{2,}/\S*', '', s.lower())
    return re.sub(r'[\W_]+', '', s)
F = [dict(t=ts(x['created_at']), s=text(x['content']), url=x['url'], app=(x.get('application') or {}).get('name'), m=len(x['media_attachments'])) for x in load('fediverse')]
B = [dict(t=ts(x['post']['record']['createdAt']), s=x['post']['record']['text'], url='https://bsky.app/profile/lok.computer/post/' + x['post']['uri'].split('/')[-1], m=len((x['post'].get('embed') or {}).get('images', []))) for x in load('bluesky')]
A = [dict(t=ts(x['connection']['connected_at']), s=(x.get('title') or '') + ' ' + ((x.get('content') or {}).get('plain') or ''), url=f"https://www.are.na/block/{x['id']}", m=0) for x in load('arena')]
S = [dict(t=ts(e[1]), s=html.unescape(e[2]), url=e[0], m=0) for e in re.findall(r'<entry>.*?<link[^>]*href="([^"]*)".*?<published>(.*?)</published>.*?<content[^>]*>(.*?)</content>', open(D + 'status.atom').read(), re.S)]
for r in F + B + A + S: r['n'] = norm(r['s'])
def match(X, Y, days=3):
    """Closest partner in Y for each x: same text at any time, or similar text within a few days."""
    out, used = [], set()
    for x in X:
        best = None
        for i, y in enumerate(Y):
            if i in used: continue
            gap = abs((x['t'] - y['t']).total_seconds())
            a, b = x['n'], y['n']
            if a and a == b and (len(a) >= 6 or gap < 86400): k = 'same'
            elif gap > days * 86400: continue
            elif min(len(a), len(b)) >= 8 and (a in b or b in a or a[:40] == b[:40]): k = 'contained'
            elif min(len(a), len(b)) >= 8 and difflib.SequenceMatcher(None, a, b, autojunk=False).ratio() > .75: k = 'similar'
            elif not a and not b and x['m'] and x['m'] == y['m'] and gap < 600: k = 'pictures only'
            elif gap < 2: k = 'same second'  # link posts: Bluesky shortens the address
            else: continue
            if best is None or gap < best[0]: best = (gap, i, k)
        if best: used.add(best[1]); out.append((best[2], best[0], x, Y[best[1]]))
    return out
def show(name, M, X, Y, n=4):
    print(f'\n## {name}: {len(M)} pairs of {len(X)} / {len(Y)}', dict(collections.Counter(m[0] for m in M)))
    print('gap', dict(collections.Counter('<1m' if g < 60 else '<1h' if g < 3600 else '<1d' if g < 86400 else '<3d' if g < 3*86400 else 'more' for _, g, _, _ in M)), 'by year', sorted(collections.Counter(m[2]['t'].year for m in M).items()))
    for k in dict.fromkeys(m[0] for m in M):
        for _, g, x, y in [m for m in M if m[0] == k][:n]:
            print(f" [{k}, {g/60:.0f} min, {x.get('app')}] {x['t']:%Y-%m-%d} {x['s'][:70]!r} m{x['m']} || {y['s'][:70]!r} m{y['m']}")
show('Fediverse / Bluesky', match(F, B), F, B)
show('Fediverse / journal', match(F, A), F, A)
show('Fediverse / status', match(F, S), F, S)
show('Bluesky / journal', match(B, A), B, A)
print('\nslurp years', sorted(collections.Counter(f['t'].year for f in F if f['app'] == 'slurp').items()))
for a in ('EchoFeed', 'arena2gts'):
    for f in [f for f in F if f['app'] == a][:22]: print(a, f['t'].date(), repr(f['s'][:110]))
for n, R in (('Fediverse', F), ('Bluesky', B)):
    c = collections.Counter(r['n'] for r in R if len(r['n']) > 5); print(n, 'repeats inside', sum(v - 1 for v in c.values() if v > 1))
