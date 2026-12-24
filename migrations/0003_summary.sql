-- The overview of the whole site, kept until an entry changes. One row.
CREATE TABLE summary (id INTEGER PRIMARY KEY CHECK (id = 1), version INTEGER NOT NULL, body TEXT NOT NULL);
-- Finds the latest change without reading every entry.
CREATE INDEX entries_updated ON entries (updated);
