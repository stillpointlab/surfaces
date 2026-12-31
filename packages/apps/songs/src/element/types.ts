/// <reference lib="dom" />
/**
 * Shared client-side types and event names for `@stillpointlab/songs-app`
 * elements and shell.
 */

export const CHECKIN_REQUEST_EVENT = 'checkin-request';
export const RELOAD_REQUEST_EVENT = 'reload-request';
export const NOTIFICATION_EVENT = 'notification';

export type SongsNavSection = 'repertoire' | 'practice' | 'exercises' | 'library';
export type SongsLibrarySubTab = 'chords' | 'note-sets' | 'licks';
export type SongsZoomLevel = 's' | 'm' | 'l';
export type SongsLyricsMode = 'off' | 'cues' | 'full';
export type SongsDisplayMode = 'none' | 'note' | 'interval' | 'chord_tones';
export type SongsColorBasis = 'maj7' | 'm7' | 'dim7';
export type SongsFullPane = 'chords' | 'pdf' | 'youtube' | null;

/** Host-provided URL builders passed from `<spl-songs-app>` to `<spl-songs-view>`. */
export interface SongsLinks {
  space(): string;
  song(slug: string): string;
}
