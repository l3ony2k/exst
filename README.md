# [ex.st](https://ex.st)

![Thread, Grid and Tape, the three views of ex.st](docs/hero.webp)

I post in too many places, so I put it all on one timeline: Fediverse, Bluesky, NeoDB, Are.na, ListenBrainz, status.cafe and my blog.

Thread is a plain list, newest first.

![Thread, with a book and a picture open beside the line](docs/thread.webp)

Grid has a row for every day and a column for every source.

![Grid, open on a day with a blog post](docs/grid.webp)

Tape runs sideways, and zooms from days out to years.

![Tape, at the scale of days](docs/tape.webp)
![Tape, at the scale of years](docs/tape-years.webp)

It works on phones, and comes in four colour sets, dark and light.

![The three views on a phone](docs/phones.webp)
![One window cut into the eight colour sets](docs/colors.webp)

(I made up the posts in these pictures.)

## How it works

It's a Cloudflare Worker with a D1 database. A cron job checks one source at a time and saves what's new. Pages only read the database, so they still load when a source is down. Pictures and videos stay where I posted them.

## Run your own

My accounts are written into the code. To use yours, change:

- the accounts in `src/sources/` and `scripts/backfill.mjs`
- the links in `src/view/render.ts` and the text in `src/view/info.ts`
- the site address in `src/page.ts` and `src/view/take.ts`, and my analytics in `src/page.ts`
- the domain in `cloudflare.config.ts` and the database ID in `database.ts`

```sh
npm install
cp .env.example .env            # read-only tokens
node scripts/backfill.mjs       # download your old posts, slowly
node scripts/import.ts --local  # load them into a local database
npm run dev
```

## License

The code is [AGPL-3.0-or-later](LICENSE). My words, pictures and badges are mine, and the fonts have [their own licenses](src/client/lok/fonts).
