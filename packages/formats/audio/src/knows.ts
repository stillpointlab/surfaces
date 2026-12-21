// How the audio format knows its own files by their first bytes (`knows` on its
// descriptor; see `FormatRegistry` in common). No DOM, and nothing of the player.
//
// A container's mark does not say what is inside it: Ogg is taken for sound,
// as its ending is here, and Matroska and WebM are left to the video format,
// whose preview plays a file of sound alone with its note.

const ascii = (head: Uint8Array, at: number, text: string): boolean =>
  head.length >= at + text.length &&
  [...text].every((letter, index) => head[at + index] === letter.charCodeAt(0));

/** An MP4 whose first brand says sound: what `.m4a` holds. */
const SOUND_BRANDS = ['M4A ', 'M4B ', 'M4P '];

/**
 * An MPEG audio frame's header, layer II or III (an MP3 with no tag before
 * it), or an AAC stream's (ADTS). Layer I is left out: its first two bytes are
 * a UTF-16 text file's byte order mark.
 */
function startsFrame(head: Uint8Array): boolean {
  if (head.length < 4 || head[0] !== 0xff) return false;
  const second = head[1];
  // ADTS: twelve bits of sync, then a layer of 0.
  if ((second & 0xf6) === 0xf0) return true;
  if ((second & 0xe0) !== 0xe0) return false;
  const version = (second >> 3) & 0b11;
  const layer = (second >> 1) & 0b11;
  const bitrate = head[2] >> 4;
  const rate = (head[2] >> 2) & 0b11;
  return (
    version !== 0b01 &&
    (layer === 0b01 || layer === 0b10) &&
    bitrate !== 0 &&
    bitrate !== 0b1111 &&
    rate !== 0b11
  );
}

/**
 * Whether `head` starts a file of sound: Ogg (`OggS`), FLAC (`fLaC`), a WAVE
 * (`RIFF….WAVE`), an MP3 by its tag (`ID3`) or its first frame, an AAC stream,
 * or an MP4 of sound (`ftyp` with an `M4A ` brand).
 */
export function isAudio(head: Uint8Array): boolean {
  return (
    ascii(head, 0, 'OggS') ||
    ascii(head, 0, 'fLaC') ||
    (ascii(head, 0, 'RIFF') && ascii(head, 8, 'WAVE')) ||
    ascii(head, 0, 'ID3') ||
    (ascii(head, 4, 'ftyp') && SOUND_BRANDS.some((brand) => ascii(head, 8, brand))) ||
    startsFrame(head)
  );
}
