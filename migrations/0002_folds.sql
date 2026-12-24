-- Entries that open only on request. Kept apart from `entries`, so that a sync never undoes a choice.
CREATE TABLE folds (
  id     TEXT PRIMARY KEY,
  folded INTEGER NOT NULL DEFAULT 1, -- 0: stays open, even with a content warning at the source
  note   TEXT                        -- what to say instead; NULL for the content warning or the usual words
) WITHOUT ROWID;
