"""Cuts each font of lok-design-system in two: the letters nearly every page needs, and the rest.

A browser fetches a font file only when the page has a character in its range, so the first
file is all that most visits load. Run it again when src/client/lok/fonts changes:

    pip install fonttools brotli && python3 scripts/split-fonts.py
"""
from pathlib import Path
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

HERE = Path(__file__).parent.parent / 'src/client'
# Latin with its accents, punctuation, arrows, and the mark for a missing character
BASIC = [(0x0, 0xFF), (0x2000, 0x206F), (0x2190, 0x21FF), (0xFFFD, 0xFFFD)]
FACES = [
    # file, family, weight, style, local name, the most it may cover
    ('IoskeleyMono-Regular', 'Ioskeley Mono', '400', 'normal', None, [(0x0, 0x2FFF), (0xA000, 0xFEFF), (0xFFFD, 0xFFFD)]),
    ('IoskeleyMono-SemiBold', 'Ioskeley Mono', '600 700', 'normal', None, [(0x0, 0x2FFF), (0xA000, 0xFEFF), (0xFFFD, 0xFFFD)]),
    ('PlexSans-Regular', 'IBM Plex Sans', '400', 'normal', 'IBM Plex Sans', None),
    ('PlexSans-SemiBold', 'IBM Plex Sans', '600 700', 'normal', 'IBM Plex Sans SemiBold', None),
    ('PlexSans-Italic', 'IBM Plex Sans', '400', 'italic', 'IBM Plex Sans Italic', None),
]
basic = {c for a, b in BASIC for c in range(a, b + 1)}


def ranges(codes):
    """U+41-5A,U+61 and so on, for a sorted run of code points."""
    out, start, last = [], None, None
    for c in sorted(codes):
        if start is None:
            start = last = c
        elif c == last + 1:
            last = c
        else:
            out.append((start, last))
            start = last = c
    if start is not None:
        out.append((start, last))
    return ','.join(f'U+{a:X}' if a == b else f'U+{a:X}-{b:X}' for a, b in out)


def cut(source, codes, target):
    options = Options()
    options.flavor = 'woff2'
    # The features a browser uses unasked, and tabular figures. No stylesheet here asks for any other,
    # and the mono's many optional alternates would more than double the file.
    options.notdef_outline = True
    font = TTFont(source)
    subsetter = Subsetter(options)
    subsetter.populate(unicodes=codes)
    subsetter.subset(font)
    font.save(target)
    return target.stat().st_size


css = ['/* Written by scripts/split-fonts.py from the fonts in lok/. Each face is two files: the browser takes the second only for a character in its range. */']
for name, family, weight, style, local, most in FACES:
    source = HERE / 'lok/fonts' / f'{name}.woff2'
    has = set(TTFont(source).getBestCmap())
    if most:
        has &= {c for a, b in most for c in range(a, b + 1)}
    for part, codes in (('', has & basic), ('-more', has - basic)):
        size = cut(source, codes, HERE / 'fonts' / f'{name}{part}.woff2')
        print(f'{name}{part}: {len(codes)} characters, {size / 1024:.1f} KB')
        src = (f'local("{local}"),' if local else '') + f'url("fonts/{name}{part}.woff2") format("woff2")'
        css.append(f'@font-face{{font-family:"{family}";font-weight:{weight};font-style:{style};font-display:swap;src:{src};unicode-range:{ranges(codes)}}}')
# The line that lok's own fonts.css ends with
css.append([l for l in (HERE / 'lok/fonts.css').read_text().splitlines() if 'Plex Fallback' in l and l.startswith('@font-face')][0])
(HERE / 'fonts.css').write_text('\n'.join(css) + '\n')
