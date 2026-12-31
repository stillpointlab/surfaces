/// <reference lib="dom" />
/**
 * Shared client-side types and event names for `@stillpointlab/songs-app`
 * elements and shell.
 */
import type { CanonicalChordQuality } from '../types.js';

export const CHECKIN_REQUEST_EVENT = 'checkin-request';
export const RELOAD_REQUEST_EVENT = 'reload-request';
export const NOTIFICATION_EVENT = 'notification';

export type SongsNavSection = 'repertoire' | 'practice' | 'exercises' | 'library';
export type SongsLibrarySubTab = 'chords' | 'note-sets' | 'licks';
export type SongsExercisesSubTab = 'transitions' | 'switch' | 'licks';
export type SongsPracticeLogFilter = 'all' | 'song' | 'drill' | 'lick';
export type SwitchDrillPattern = 'stay' | 'shift';
export type SongsZoomLevel = 's' | 'm' | 'l';
export type SongsLyricsMode = 'off' | 'cues' | 'full';
export type SongsDisplayMode = 'none' | 'note' | 'interval' | 'chord_tones';
export type SongsColorBasis = 'maj7' | 'm7' | 'dim7';
export type SongsFullPane = 'chords' | 'pdf' | 'youtube' | null;

/** One chord slot inside the editable Switch Drills sequence. */
export interface SwitchDrillChord {
  rootPc: number;
  quality: CanonicalChordQuality;
  bassPc: number | null;
  useSharps: boolean;
  /** Optional song-derived voicing ID (`library/chords.yaml`) or category fallback. */
  voicingId?: string;
  voicingCategory?: string;
  stringSet?: string;
  /** Arpeggio & scale note-set IDs (`library/note-sets.yaml`). */
  arpId: string;
  scaleId: string;
}

/** Host-provided URL builders passed from `<spl-songs-app>` to `<spl-songs-view>`. */
export interface SongsLinks {
  space(): string;
  song(slug: string): string;
}
