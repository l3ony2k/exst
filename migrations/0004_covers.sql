-- Pictures looked up apart from the feeds. An album, by its id at Spotify: only the picture's id is kept.
-- A blog post, by its address: the address of its picture. '' when there is none.
CREATE TABLE covers (id TEXT PRIMARY KEY, image TEXT NOT NULL) WITHOUT ROWID;
ALTER TABLE listens ADD COLUMN album TEXT;
