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
