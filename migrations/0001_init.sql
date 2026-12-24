-- One row per trace. `body` is the whole entry as JSON; the other columns are for finding it.
CREATE TABLE entries (
  id      TEXT PRIMARY KEY,           -- "source:id at the source"
  source  TEXT NOT NULL,
  at      INTEGER NOT NULL,           -- ms since epoch
  day     TEXT NOT NULL,              -- YYYY-MM-DD in the site's time zone
  thread  TEXT,                       -- id of the first post, on own replies only
  body    TEXT NOT NULL,
  missing INTEGER NOT NULL DEFAULT 0, -- checks in a row that did not find it
  gone    INTEGER NOT NULL DEFAULT 0, -- 1: deleted at the source, body emptied
  updated INTEGER NOT NULL
);
CREATE INDEX entries_day ON entries (day);
CREATE INDEX entries_source_at ON entries (source, at);
CREATE INDEX entries_thread ON entries (thread) WHERE thread IS NOT NULL;

-- Single plays. Each day of them becomes one entry.
CREATE TABLE listens (
  at INTEGER NOT NULL, track TEXT NOT NULL, artist TEXT NOT NULL, url TEXT,
  PRIMARY KEY (at, track)
) WITHOUT ROWID;

-- Ids that must never be shown, so that a sync does not bring them back. No content.
CREATE TABLE held (id TEXT PRIMARY KEY) WITHOUT ROWID;

CREATE TABLE sources (
  id TEXT PRIMARY KEY, due INTEGER NOT NULL DEFAULT 0, ok_at INTEGER,
  fails INTEGER NOT NULL DEFAULT 0, note TEXT
) WITHOUT ROWID;
