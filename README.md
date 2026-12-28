# ex.st

![Thread, Grid and Tape, the three views of ex.st](docs/hero.webp)

*exist* with the i missing. A long timeline of what lok leaves around the web: Fediverse, Bluesky, NeoDB, Are.na, ListenBrainz, status.cafe and a blog.

One Cloudflare Worker with a D1 database. Every two minutes it visits at most one source, and pages only ever read the database.

## Three views

**Thread**: one line a trace, newest first. Rows open beside the line they came from.

![Thread, with a book and a picture open beside the line](docs/thread.webp)

**Grid**: a row for every day, a column for every source, and the day in the middle opened.

![Grid, open on a day with a blog post](docs/grid.webp)

**Tape**: time runs sideways, with what was posted above the line and what was read, watched or saved below it.

![Tape, at the scale of days](docs/tape.webp)

The same tape at the scale of years, and all three on a phone:

![Tape, at the scale of years](docs/tape-years.webp)
![The three views on a phone](docs/phones.webp)

Four colour sets, each in dark and light:

![One window cut into the eight colour sets](docs/colors.webp)

The entries in these pictures are made up.

## How it is built

| Path | Holds |
|---|---|
| `src/sources/` | one file per source: fetch it, turn it into entries. Listed in `index.ts` |
| `src/store.ts` | saving, own threads, deletions, reading by month |
| `src/sync.ts` | which source is next, longer waits after failures |
| `src/worker.ts` | the pages, `/` (leads to the view looked at last, kept in the cookie `view`), `/api/month/2026-12`, the scheduled run |
| `src/page.ts` | fills `thread.html`, `grid.html` and `tape.html` with the overview and the newest rows |
| `src/view/` | how things look, as HTML text; used by the Worker and the browser |
| `src/client/` | what runs in the browser: one file and one stylesheet per view. `lok/` is a copy of lok-design-system |
| `migrations/` | database tables |
| `scripts/` | the one-time import of old entries, and `fold.ts` |
| `src/view/info.ts` | the four tabs of Info: the words, the projects, the badges (what is copied is in `take.ts`). `npm run deploy` refuses while `DRAFTS` names a tab |
| `scripts/badges.py`, `scripts/og.mjs` | draw the 88x31 badges and `public/og.png`, pixel by pixel |

## Rules

- Fediverse and Bluesky: public posts and own replies to them. Boosts and replies to others stay out.
- One trace is one line: a thread takes one, and one more each time it goes on after a day's pause. The overview (SQL in `store.ts`) and `toRows` must count alike; a test compares them.
- Media is never stored, only its address.
- An entry that is missing at its source twice in a row is emptied and keeps only its date.
- NeoDB is looked through page by page, one more at every visit, about once a day: a work on no shelf in two rounds is emptied too, as is a mark made private.
- Ids in the `held` table never come in.
- Entries can be folded: they keep their place, and open on request. A content warning at the source folds by itself, and a choice in the `folds` table wins over it. A fold on a first post covers its thread.

## Work on it

```sh
npm install
cp .env.example .env            # read-only tokens
npm run check                   # types and tests
node scripts/backfill.mjs       # slow download into .import/, which is never committed
node scripts/import.ts --local  # fill the local database; --remote fills the real one, once
npm run dev
node scripts/fold.ts <id or url> --note "Spoilers"
```

## Pictures that are looked up

Feeds of songs and blog posts name no picture. The sync asks for the ones it has not seen, at most five per visit, and keeps the answer in `covers`: Spotify's public oEmbed for albums, the page's own `og:image` for posts. For the history, `node scripts/covers.ts` asks slowly and can be stopped and started; run `scripts/import.ts` afterwards.

## Cards beside the thread

`src/client/beside.ts` works out where they go. When cards of nearby rows are taller together than the window, the thread holds still (sticky, with room after it) while they pass. It is plain arithmetic, tested in `test/beside.test.ts`.
