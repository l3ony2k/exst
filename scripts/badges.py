"""Draws the 88x31 badges, pixel by pixel, in the frame that lok.computer and l3on.site use.

    python3 scripts/badges.py [folder]     (needs ImageMagick)

Every picture is a grid of these six greys, and one green light. Each is also made in light, by the
colours of the light ones there. The first of a kind is the default and has the plain name:
88x31.gif, 88x31-light.gif, then 88x31-cat.gif, 88x31-cat-light.gif and so on.
"""
import subprocess, sys, tempfile
from pathlib import Path

INK = {' ': '111111', '.': '1a1a1a', '-': '333333', '+': '555555', 'o': '808080', '#': 'dddddd', 'g': '1eff00'}
LIGHT = {' ': 'eeeeee', '.': 'e5e5e5', '-': 'cccccc', '+': 'aaaaaa', 'o': '7f7f7f', '#': '222222', 'g': '17ac10'}
W, H = 88, 31

GLYPHS = {  # bold name, grey dot, thin ending, as on the other two; the last row stands on the line
    'E': ['.####.', '##..##', '######', '##....', '##....', '.#####'],
    'X': ['##..##', '##..##', '.####.', '.####.', '##..##', '##..##'],
    's': ['.####', '#....', '.###.', '....#', '....#', '####.'],
    't': ['#...', '#...', '####', '#...', '#...', '#...', '.###'],
    '@': ['.#####.', '#.....#', '#.###.#', '#.#.#.#', '#.####.', '#......', '.#####.'],
}
CAT = ['++.......++', '+-+.....+-+', '+--+++++--+', '+---------+', '+-##---##-+', '+-##---##-+', '+----o----+', '+---------+', '.+++++++++.']
MAIL = ['+++++++++++', '++-------++', '+-+-----+-+', '+--+---+--+', '+---+++---+', '+---------+', '+---------+', '+++++++++++']
LINE = 18  # the row letters stand on


class Badge:
    def __init__(self, green=False):
        self.px = [[' '] * W for _ in range(H)]
        self.box(0, 0, W, H, '+', ' ')
        self.box(4, 4, 80, 5, '+', '-')
        self.box(4, 8, 80, 15, '+', '.')
        self.box(4, 22, 80, 5, '+', '-')
        self.fill(6, 6, 9, 1, 'o')
        for x in (77, 79, 81): self.fill(x, 6, 1, 1, 'o')
        for x in (6, 9, 12): self.fill(x, 24, 2, 1, 'o')
        self.fill(81, 24, 1, 1, 'g' if green else 'o')

    def fill(self, x, y, w, h, c):
        for j in range(y, y + h):
            for i in range(x, x + w): self.px[j][i] = c

    def box(self, x, y, w, h, line, inside):
        self.fill(x, y, w, h, line)
        self.fill(x + 1, y + 1, w - 2, h - 2, inside)

    def inside(self, x, y, c):
        """Only between the bars, so that what moves is cut off by the frame."""
        if 5 <= x < 83 and 9 <= y < 22: self.px[y][x] = c

    def art(self, x, y, rows):
        for j, row in enumerate(rows):
            for i, c in enumerate(row):
                if c != '.': self.inside(x + i, y + j, c)

    def glyph(self, x, name):
        rows = GLYPHS[name]
        self.art(x, LINE + 1 - len(rows), rows)
        return x + len(rows[0])

    def dots(self, *clear):
        """The ground of the site. `clear` are the stretches that text stands on."""
        for x in range(8, 82, 4):
            for y in (11, 15, 19):
                if not any(a <= x < b for a, b in clear): self.inside(x, y, '-')

    def name(self, x, up=0.0):
        """ex.st, its dot on the way (0 to 1) to being the i. 29 wide."""
        x = self.glyph(x, 'E') + 1
        x = self.glyph(x, 'X') + 2
        top = LINE - 1 - round(7 * up)
        for y in range(max(top + 3, 13), LINE + 1): self.art(x, y, ['##'])
        self.art(x, top, ['##' if up == 1 else 'oo'] * 2)
        x = self.glyph(x + 4, 's') + 1
        return self.glyph(x, 't')

    def address(self, x, hop=0):
        """i@ex.st. 42 wide."""
        self.art(x, 10 - hop, ['##'] * 2)
        self.art(x, 13, ['##'] * 6)
        x = self.glyph(x + 4, '@') + 2
        return self.name(x)


# ex.st says "exist" for a while: (how far the dot is up, 1/100 s)
RISE = [(0, 220), (.3, 5), (.6, 5), (.85, 5), (1, 200), (.85, 5), (.6, 5), (.3, 5)]


def dots():
    for up, t in RISE:
        b = Badge(up == 1); b.dots((25, 60)); b.name(29, up); yield b, t


def cat():
    for up, t in RISE:
        # It blinks once while nothing else happens
        for shut, part in ([(False, t - 100), (True, 12), (False, 88)] if t == 220 else [(False, t)]):
            b = Badge(up == 1); b.art(20, 11, blink(shut)); b.name(38, up); yield b, part


def blink(shut):
    return [r.replace('##', '--') if shut and i == 4 else r for i, r in enumerate(CAT)]


CARDS = [(0, 1, 8), (11, 0, 7), (20, 1, 6), (28, 0, 8)]  # where, above the line or below, how wide
BARS = [1, 0, 2, 1, 0, 1, 2, 2, 0, 1, 1, 0]
def tape():
    loop = 36
    for step in range(loop):
        b = Badge(step // 6 % 2 == 0)
        for x in range(43, 83): b.inside(x, 15, '+')
        for turn in (0, 1, 2):
            shift = 43 - step + turn * loop
            for i, n in enumerate(BARS):
                for y in range(15 - n, 16 + n): clip(b, shift + i * 3, y, 'o' if n else '+')
            for at, above, wide in CARDS:
                y = 9 if above else 18
                for j in range(4):
                    for i in range(wide):
                        edge = i in (0, wide - 1) or j in (0, 3)
                        clip(b, shift + at + i, y + j, '+' if edge else '#' if j == 1 and i < wide - 3 else '-')
                clip(b, shift + at, 13 if above else 17, '+'); clip(b, shift + at, 14 if above else 16, '+')
        b.fill(42, 9, 1, 13, '+')
        b.name(9)
        yield b, 12


def clip(b, x, y, c):
    if x > 42: b.inside(x, y, c)


def grid():
    # Days as columns, sources as rows; now and then a new day comes in on the right
    import random
    r = random.Random(24)
    days = [[r.choice([0, 0, 1, 2, 3]) for _ in range(3)] for _ in range(24)]
    for step in range(24):
        b = Badge(step % 2 == 0)
        for i in range(9):
            for j, v in enumerate(days[(step + i) % 24]):
                x, y = 45 + i * 4, 10 + j * 4
                if v == 0: b.inside(x + 1, y + 1, '-')
                else: b.art(x, y, [' +o#'[v] * 3] * 3)
        b.name(9)
        yield b, 50


HOP = [(0, 260), (1, 7), (0, 7), (1, 7), (0, 7)]


def mail():
    for up, t in HOP:
        b = Badge(up == 1); b.art(15, 12, MAIL); b.address(31, up); yield b, t


def mail_dots():
    for up, t in HOP:
        b = Badge(up == 1); b.dots((19, 68)); b.address(23, up); yield b, t


def mail_cat():
    for up, t in HOP:
        for shut, part in ([(False, 160), (True, 12), (False, 88)] if t == 260 else [(False, t)]):
            b = Badge(up == 1); b.art(15, 11, blink(shut)); b.address(31, up); yield b, part


def save(name, frames, ink, folder):
    with tempfile.TemporaryDirectory() as tmp:
        args = ['magick', '-loop', '0']
        for n, (badge, t) in enumerate(frames):
            f = Path(tmp) / f'{n}.ppm'
            f.write_bytes(b'P6 88 31 255\n' + bytes.fromhex(''.join(ink[c] for row in badge.px for c in row)))
            args += ['-delay', str(t), str(f)]
        subprocess.run([*args, '-layers', 'OptimizeFrame', str(folder / f'{name}.gif')], check=True)


KINDS = {
    '88x31': {'dots': dots, 'cat': cat, 'tape': tape, 'grid': grid},
    'email-88x31': {'letter': mail, 'dots': mail_dots, 'cat': mail_cat},
}

if __name__ == '__main__':
    out = Path(sys.argv[1] if len(sys.argv) > 1 else 'public')
    out.mkdir(parents=True, exist_ok=True)
    for kind, variants in KINDS.items():
        for i, (name, make) in enumerate(variants.items()):
            for ink, end in ((INK, ''), (LIGHT, '-light')):
                save(kind + (f'-{name}' if i else '') + end, make(), ink, out)
