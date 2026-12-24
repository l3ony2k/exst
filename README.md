# ex.st

*exist* with the i missing. A long timeline of what lok leaves around the web: Fediverse, Bluesky, NeoDB, Are.na, ListenBrainz, status.cafe and a blog.

One Cloudflare Worker with a D1 database. Every two minutes it visits at most one source, and pages only ever read the database.

| Path | Holds |
|---|---|
| `src/sources/` | one file per source: fetch it, turn it into entries. Listed in `index.ts` |
| `src/store.ts` | saving, own threads, deletions, reading by month |
| `src/sync.ts` | which source is next, longer waits after failures |
| `src/worker.ts` | `/api/overview`, `/api/month/2026-12`, the scheduled run |
| `migrations/` | database tables |
| `scripts/` | the one-time import of old entries |

## Rules

- Fediverse and Bluesky: public posts and own replies to them. Boosts and replies to others stay out.
- Media is never stored, only its address.
- An entry that is missing at its source twice in a row is emptied and keeps only its date.
- Ids in the `held` table never come in.

## Work on it

```sh
npm install
cp .env.example .env            # read-only tokens
npm run check                   # types and tests
node scripts/backfill.mjs       # slow download into .import/, which is never committed
node scripts/import.ts --local  # fill the local database
npm run dev
```
