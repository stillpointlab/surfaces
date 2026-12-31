/// <reference lib="dom" />
// `./element`: `<spl-songs-view>` and pure DOM/SVG helpers. Deliberately does
// not export or register `<spl-songs-create>` (which lives in `./create-element`)
// and carries no zod or core imports.

export { SongsView } from './songs-view.js';
export type { SongsViewState } from './songs-view.js';
export {
  renderInteractiveFretboardSvg,
  renderRhythmStaffSvg,
  renderVerticalFretboardSvg,
  VERTICAL_STRINGS,
} from './svg.js';
export {
  extractYouTubeVideoId,
  renderYouTubePlayer,
  safeExternalUrl,
  youtubeEmbedUrl,
} from './youtube.js';
export { CHECKIN_REQUEST_EVENT, NOTIFICATION_EVENT, RELOAD_REQUEST_EVENT } from './types.js';
export type {
  SongsColorBasis,
  SongsDisplayMode,
  SongsFullPane,
  SongsLibrarySubTab,
  SongsLinks,
  SongsLyricsMode,
  SongsNavSection,
  SongsZoomLevel,
} from './types.js';
