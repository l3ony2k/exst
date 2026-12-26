export type SourceId = 'fediverse' | 'bluesky' | 'neodb' | 'arena' | 'music' | 'status' | 'blog';

/** Media stays where it was posted: only its address is kept. */
export interface Media {
  type: 'image' | 'video' | 'gif' | 'audio';
  url: string;
  thumb?: string;
  w?: number;
  h?: number;
  alt?: string;
}

export interface Card { url: string; title?: string; text?: string; image?: string }

export interface Track { title: string; artist: string; url?: string; plays: number; /** Id of the album's picture at Spotify. */ cover?: string }

export interface Counts { replies?: number; boosts?: number; likes?: number }

export interface Entry {
  id: string;
  source: SourceId;
  at: number;
  url: string;
  title?: string;
  text?: string;
  /** How to read `text`. Plain text unless set. */
  format?: 'md';
  /** The text with its formatting, as the source sent it. Only when it has any; `richHtml` makes it safe. */
  html?: string;
  media?: Media[];
  card?: Card;
  /** Content warning. */
  warning?: string;
  sensitive?: boolean;
  /** Custom emoji used in the text: name to picture. */
  emoji?: Record<string, string>;
  /** What others did with a post, as of the last visit. Only when there is something. */
  counts?: Counts;
  /** The own post this one replies to. */
  parent?: string;
  work?: { act: 'want' | 'doing' | 'done' | 'dropped' | 'review'; kind: string; rating?: number; cover?: string };
  face?: string;
  /** How long a post takes to read, in minutes. */
  minutes?: number;
  music?: { plays: number; top: string; tracks: Track[] };
}

export interface Listen { at: number; track: string; artist: string; url: string | null; /** Spotify album id. */ album?: string | null; cover?: string | null }

/** What one visit to a source brings back. */
export interface Pull {
  entries: Entry[];
  /** Everything at the source since this moment is in `entries`, so what is absent was deleted. */
  completeSince?: number;
  /** Ids that still exist there but are not public: not new here, and not deleted either. */
  present?: string[];
  /** One older page: what there is between two moments, both left out. For deletions only, so nothing on it is new here. */
  past?: { from: number; to: number; ids: string[] };
  listens?: Listen[];
  /** What to hand to the next visit. */
  state?: unknown;
  /** The end of a look through all there is, begun at `since`: what is older and has no id that starts like one of these was deleted. */
  all?: { since: number; ids: string[] };
}

export interface Secrets {
  FEDI_ACCESS_TOKEN: string;
  NEODB_ACCESS_TOKEN: string;
  ARENA_ACCESS_TOKEN: string;
}

export interface Source {
  id: SourceId;
  /** Minutes between visits. */
  every: number;
  /** `state` is what the last visit left, if it left something. */
  pull(secrets: Secrets, state?: unknown): Promise<Pull>;
}

/** An entry as the site gets it. */
export type Shown = Partial<Omit<Entry, 'warning' | 'parent'>> & Pick<Entry, 'id' | 'source' | 'at'> & {
  day: string;
  thread?: string;
  /** Deleted at the source: only its moment is left. */
  gone?: true;
  /** Set when the entry is folded: the words to show until it is opened. On a first post it covers the thread. */
  fold?: string;
};

/** One line on the site: an entry, or a part of a thread. */
export type Row = Shown & {
  /** The thread went on after a pause, and this line is that part. */
  later?: true;
  /** Posts that follow in the same line. */
  more?: number;
  /** The whole thread, oldest first. */
  parts?: Shown[];
  /** More lines of one source on one day than anyone would read, as one line. Newest first. */
  pile?: Row[];
};

export interface Overview {
  /** Changes whenever anything on the site does. */
  version: number;
  /** The first day with a trace. */
  start: string;
  /** Month to version: a month's address changes only when its content does. */
  months: Record<string, number>;
  /** Pairs: days since the one before (the first since `start`), and lines on that day. For music, plays. */
  days: Partial<Record<SourceId, number[]>>;
  /** When each source was last read. */
  checked: Partial<Record<SourceId, number>>;
}
