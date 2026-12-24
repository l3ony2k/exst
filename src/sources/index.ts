import type { Source } from '../types.ts';
import { arena } from './arena.ts';
import { blog, status } from './atom.ts';
import { bluesky } from './bluesky.ts';
import { fediverse } from './fediverse.ts';
import { music } from './music.ts';
import { neodb } from './neodb.ts';

/** To add a source: write its file, then list it here. */
export const SOURCES: Source[] = [fediverse, bluesky, neodb, arena, music, status, blog];
