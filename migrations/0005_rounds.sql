-- How far a slow look through everything at a source has come, as JSON. One row per source that needs it.
CREATE TABLE rounds (source TEXT PRIMARY KEY, state TEXT NOT NULL) WITHOUT ROWID;
