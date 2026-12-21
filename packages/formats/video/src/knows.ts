// How the video format knows its own files by their first bytes (`knows` on its
// descriptor; see `FormatRegistry` in common). No DOM, and nothing of the player.

/** An MPEG-TS packet's length; each starts with the sync byte. */
const TS_PACKET = 188;
const TS_SYNC = 0x47;

/**
 * Whether `head` starts an MPEG transport stream, as an HLS segment under
 * `.ts` is: the sync byte at the start of the first packet and of each further
 * one the head reaches (bytes 0, 188 and 376 of 512). Two packets at least, so
 * a file that only starts with a `G` is not one.
 */
export function isMpegTs(head: Uint8Array): boolean {
  if (head.length <= TS_PACKET) return false;
  for (let at = 0; at < head.length; at += TS_PACKET) {
    if (head[at] !== TS_SYNC) return false;
  }
  return true;
}

const ascii = (head: Uint8Array, at: number, text: string): boolean =>
  head.length >= at + text.length &&
  [...text].every((letter, index) => head[at + index] === letter.charCodeAt(0));

/**
 * First brands of an ISO media file that is not a film: a picture (AVIF, HEIF)
 * or sound alone (`.m4a`). Their own formats tell them; this one passes them
 * over, whatever order a host registers the three in.
 */
const NOT_FILM = ['avif', 'avis', 'heic', 'heix', 'mif1', 'msf1', 'M4A ', 'M4B ', 'M4P '];

/**
 * Whether `head` starts an ISO media file that may be a film: an MP4 or a
 * QuickTime movie, by the `ftyp` box it opens with.
 */
export function isIsoFilm(head: Uint8Array): boolean {
  return ascii(head, 4, 'ftyp') && !NOT_FILM.some((brand) => ascii(head, 8, brand));
}

/**
 * Whether `head` starts a Matroska or WebM file, by its EBML mark. The mark
 * does not say whether there is a picture inside: a file of sound alone plays
 * here too, under the preview's note.
 */
export function isMatroska(head: Uint8Array): boolean {
  return (
    head.length >= 4 && head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3
  );
}

/** Whether `head` starts a file this format opens: a film's container, or a segment of a stream. */
export function isVideo(head: Uint8Array): boolean {
  return isIsoFilm(head) || isMatroska(head) || isMpegTs(head);
}
