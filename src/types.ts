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

export interface Track { title: string; artist: string; url?: string; plays: number }

export interface Entry {
  id: string;
  source: SourceId;
  at: number;
  url: string;
  title?: string;
  text?: string;
  /** How to read `text`. Plain text unless set. */
  format?: 'md';
  media?: Media[];
  card?: Card;
  /** Content warning. */
  warning?: string;
  sensitive?: boolean;
  /** Custom emoji used in the text: name to picture. */
  emoji?: Record<string, string>;
  /** The own post this one replies to. */
  parent?: string;
  work?: { act: 'want' | 'doing' | 'done' | 'dropped' | 'review'; kind: string; rating?: number; cover?: string };
  face?: string;
  music?: { plays: number; top: string; tracks: Track[] };
}

export interface Listen { at: number; track: string; artist: string; url: string | null }

/** What one visit to a source brings back. */
export interface Pull {
  entries: Entry[];
  /** Everything at the source since this moment is in `entries`, so what is absent was deleted. */
  completeSince?: number;
  /** Ids that still exist there but are not public: not new here, and not deleted either. */
  present?: string[];
  listens?: Listen[];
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
  pull(secrets: Secrets): Promise<Pull>;
}
