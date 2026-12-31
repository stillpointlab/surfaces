/**
 * Shared DOM-free types for `@stillpointlab/songs-app`: YAML/JSONL file schemas,
 * music theory & fretboard structures, transition analysis, and projected host views.
 * Zero runtime code so `./types` stays tree-shakeable and zod-free.
 */

// ---- Manifest (`songs.yaml`) -----------------------------------------------

export type CapabilityItemKind = 'check' | 'counter';

export interface SongsCapabilityItem {
  id: string;
  label: string;
  kind: CapabilityItemKind;
  /** Target count when `kind === 'counter'` (defaults to 1 if omitted). */
  target?: number;
}

export interface SongsCapabilityGroup {
  id: string;
  label: string;
  items: SongsCapabilityItem[];
}

export interface SongsVoicingCategory {
  id: string;
  label: string;
}

export interface SongsManifest {
  version: 1;
  title?: string;
  capabilities: SongsCapabilityGroup[];
  voicing_categories: SongsVoicingCategory[];
  pdf_dir: string;
}

// ---- Library: Chords (`library/chords.yaml`) -------------------------------

export type GuitarStringNumber = 1 | 2 | 3 | 4 | 5 | 6;
export type VoicingNoteRole = 'root' | 'tone' | 'optional';

/** Note inside a movable shape (`offset >= 0` relative to the lowest fretted note). */
export interface MovableVoicingNote {
  string: GuitarStringNumber;
  offset: number;
  role: VoicingNoteRole;
  label?: string;
}

/** Note inside a concrete shape (`fret` is absolute `0..24`, allowing open strings). */
export interface ConcreteVoicingNote {
  string: GuitarStringNumber;
  fret: number;
  role: VoicingNoteRole;
  label?: string;
}

interface LibraryVoicingBase {
  id: string;
  name: string;
  quality: string;
  qualities?: string[];
  categories: string[];
  root_string?: GuitarStringNumber;
  string_set?: string;
}

export interface MovableLibraryVoicing extends LibraryVoicingBase {
  movable: true;
  key_root?: string;
  notes: MovableVoicingNote[];
}

export interface ConcreteLibraryVoicing extends LibraryVoicingBase {
  movable: false;
  key_root: string;
  notes: ConcreteVoicingNote[];
}

export type LibraryVoicing = MovableLibraryVoicing | ConcreteLibraryVoicing;

export interface LibraryChordsFile {
  voicings: LibraryVoicing[];
}

// ---- Library: Note Sets (`library/note-sets.yaml`) -------------------------

export type NoteSetKind = 'scale' | 'arpeggio' | 'cell';

export interface LibraryNoteSet {
  id: string;
  name: string;
  kind: NoteSetKind;
  /** Pitch-class offsets in semitones (`0..11`), sorted and deduplicated. */
  intervals: number[];
  /** Optional semitone shift from chord root (e.g., `4` for dim7 from 3rd). */
  root_offset?: number;
  tags?: string[];
  notes?: string;
}

export interface LibraryNoteSetsFile {
  note_sets: LibraryNoteSet[];
}

// ---- Library: Licks (`library/licks.yaml`) ---------------------------------

export interface LibraryLick {
  id: string;
  name: string;
  progression: string;
  key: string;
  zone?: string;
  tags?: string[];
  match_qualities?: string[];
  ascii: string;
}

export interface LibraryLicksFile {
  licks: LibraryLick[];
}

// ---- Song File (`songs/<slug>.yaml`) ---------------------------------------

export type SongStage = 'memorized' | 'in_progress' | 'picked';
export type SongTimeSignature = '4/4' | '3/4';
export type FretZoneKey = '0-4' | '4-7' | '7-10' | '9-12';

export interface SongRepeatSpec {
  first_ending_bar: number;
  second_ending?: string;
}

export interface SongVariation {
  name: string;
  /** Sparse overrides keyed by `'Sec:Bar'` (e.g. `'A:2': '| B7 |'`). */
  overrides: Record<string, string>;
}

export interface SongArrangementDefaults {
  voicing_category?: string;
  voicing_id?: string;
  string_set?: string;
  fret_zone?: FretZoneKey;
}

export interface SongSlotOverride {
  voicing?: string;
  arpeggio?: string;
  scale?: string;
  inline_voicing?: (MovableVoicingNote | ConcreteVoicingNote)[];
}

export interface SongArrangement {
  name: string;
  variation?: string;
  defaults: SongArrangementDefaults;
  /** Overrides keyed by `'Sec:Bar.Slot'` (e.g. `'A:5.1'`). */
  slots?: Record<string, SongSlotOverride>;
}

export interface SongTab {
  id: string;
  name: string;
  bars?: string;
  key: string;
  arrangement?: string;
  tags?: string[];
  ascii: string;
}

/** Local PDF reference (`file` relative to `pdf_dir`). Stays open for future CM library locators. */
export interface SongPdfRef {
  file: string;
  page: number;
  [extra: string]: unknown;
}

export type SongReferencePlatform = 'youtube' | 'spotify';
export type SongReferenceKind = 'performance' | 'tutorial';

export interface SongReference {
  id: string;
  platform: SongReferencePlatform;
  kind: SongReferenceKind;
  label: string;
  url: string;
}

export interface SongCapabilitiesState {
  counters?: Record<string, number>;
  completed?: string[];
}

export interface SongFile {
  title: string;
  artist: string;
  sheet_key: string;
  my_key: string;
  bpm: number;
  rhythm: string;
  stage: SongStage;
  time_signature?: SongTimeSignature;
  form?: string[];
  repeats?: Record<string, SongRepeatSpec>;
  sections: Record<string, string>;
  variations?: Record<string, SongVariation>;
  arrangements?: Record<string, SongArrangement>;
  lyrics?: Record<string, string>;
  tabs?: SongTab[];
  pdf?: SongPdfRef;
  references?: SongReference[];
  capabilities?: SongCapabilitiesState;
}

// ---- Practice Log (`log/sessions.jsonl`) -----------------------------------

export type PracticeSessionType = 'song' | 'drill' | 'lick';
export type PracticeFluency = 'sticky' | 'connecting' | 'fluid';

export interface PracticeSessionEntry {
  date: string;
  type: PracticeSessionType;
  item: string;
  song_id?: string;
  details: string;
  bpm?: number;
  rhythm?: string;
  mins: number;
  fluency?: PracticeFluency;
}

// ---- Music Theory & Fretboard ----------------------------------------------

export type CanonicalChordQuality =
  | 'maj'
  | 'maj7'
  | 'maj9'
  | '6'
  | 'm'
  | 'm6'
  | '6/9'
  | 'm7'
  | 'm9'
  | 'm(maj7)'
  | 'm7b5'
  | 'dim7'
  | '7'
  | '9'
  | '13'
  | '7sus4'
  | '7b9'
  | '7#9'
  | '7#5'
  | '7b5'
  | '7#11'
  | '7alt';

export type ChordFamily = 'maj7' | 'm7' | '7' | 'm7b5' | 'dim7';
export type ChordAltClass = 'maj7' | 'm7' | '7nat' | '7alt' | 'm7b5' | 'dim7';

export interface ParsedChord {
  rootPc: number;
  quality: CanonicalChordQuality;
  bassPc: number | null;
  raw: string;
}

export type ChartSlotToken =
  | {
      kind: 'chord';
      chord: ParsedChord;
      label: string;
      beats: number;
      slotId: string;
      barAddr: string;
      useSharps: boolean;
    }
  | {
      kind: 'repeat-bar';
      slotId: string;
      barAddr: string;
      beats: number;
    }
  | {
      kind: 'no-chord';
      slotId: string;
      barAddr: string;
      beats: number;
    };

export interface ResolvedChartBar {
  barNum: number;
  addr: string;
  slots: ChartSlotToken[];
  isOverridden: boolean;
  lyric: string;
  isFirstEnding: boolean;
  secondEnding?: ResolvedChartBar;
}

export interface ResolvedChartSection {
  name: string;
  pickupLyric: string;
  hasRepeat: boolean;
  bars: ResolvedChartBar[];
}

export type FunctioningChordDegree = '1' | 'b3' | '3' | 'b5' | '5' | '#5';

export interface FunctioningChordTone {
  degree: FunctioningChordDegree;
  role: 'root' | 'third' | 'fifth';
  interval: number;
}

export interface FretboardPoint {
  string: GuitarStringNumber;
  fret: number;
  pc: number;
  role: VoicingNoteRole | NoteSetKind;
  /** Semitone offset relative to chord root (`0..11`). */
  rel: number;
  noteName: string;
  label?: string;
}

export interface SolvedVoicing {
  voicingId: string;
  voicingName: string;
  points: FretboardPoint[];
  minFret: number;
  maxFret: number;
}

export type TransitionMatchLevel = 'exact' | 'altered' | 'family';
export type HarmonicRhythmFilter = 'all' | 'slow' | 'quick';

export interface ChordGravityItem {
  key: string;
  rootPc: number;
  quality: CanonicalChordQuality;
  label: string;
  count: number;
  songSlugs: string[];
}

export interface SharedTransitionHit {
  songSlug: string;
  songTitle: string;
  myKey: string;
  variationId: string;
  isVariation: boolean;
}

export interface SharedTransition {
  signature: string;
  chords: Array<{
    rootPc: number;
    quality: CanonicalChordQuality;
    bassPc: number | null;
    label: string;
    beats: number;
    useSharps: boolean;
  }>;
  count: number;
  hits: SharedTransitionHit[];
}

export interface TransitionAnalysisResult {
  gravity: ChordGravityItem[];
  transitions: SharedTransition[];
}

// ---- Capability Progress & Projected Space Views ---------------------------

export type CapabilityStep = 'empty' | 'started' | 'midway' | 'nearly' | 'complete';

export interface SongCapabilityGroupProgress {
  id: string;
  label: string;
  ratio: number;
  step: CapabilityStep;
  completedCount: number;
  totalCount: number;
}

export type SongsDirtyFileKind = 'manifest' | 'library' | 'song' | 'log';

export interface SharedSongsDirtyFile {
  path: string;
  kind: SongsDirtyFileKind;
  newFile?: true;
  movedFrom?: string;
}

export interface SharedSongsSongSummary {
  slug: string;
  path: string;
  title: string;
  artist: string;
  sheetKey: string;
  myKey: string;
  bpm: number;
  rhythm: string;
  stage: SongStage;
  timeSignature: SongTimeSignature;
  capabilityProgress: SongCapabilityGroupProgress[];
  /** Full parsed song document when valid (used by Exercises transition & cross-song matchers). */
  song?: SongFile | null;
  parseError?: string;
  warnings?: string[];
}

export interface SharedSongsSpace {
  manifestPath: string;
  spacePath: string;
  title?: string;
  manifest: SongsManifest | null;
  manifestErrors?: string[];
  songs: SharedSongsSongSummary[];
  voicings: LibraryVoicing[];
  noteSets: LibraryNoteSet[];
  licks: LibraryLick[];
  sessions: PracticeSessionEntry[];
  pdfFiles: string[];
  enabled: boolean;
  dirty: SharedSongsDirtyFile[];
  warnings: string[];
}

export interface SharedSongsSongState {
  manifestPath: string;
  spacePath: string;
  spaceTitle?: string;
  manifest: SongsManifest | null;
  slug: string;
  path: string;
  song: SongFile | null;
  parseError?: string;
  resolvedSections: Record<string, ResolvedChartSection>;
  capabilityProgress: SongCapabilityGroupProgress[];
  voicings: LibraryVoicing[];
  noteSets: LibraryNoteSet[];
  licks: LibraryLick[];
  /** Repertoire summaries and practice sessions so Practice / Exercises work from a song route. */
  songs?: SharedSongsSongSummary[];
  sessions?: PracticeSessionEntry[];
  pdfFiles: string[];
  enabled: boolean;
  dirty: SharedSongsDirtyFile[];
  warnings: string[];
}
