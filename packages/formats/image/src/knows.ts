// How the image format knows its own files by their first bytes (`knows` on
// its descriptor; see `FormatRegistry` in common): the signatures alone, so the
// `./format` entry stays a few hundred bytes. `shared/headers.ts` reads the
// same signatures and the size after them, and a test holds the two together.
//
// An SVG is not told here: it is text, and text has no mark.

const starts = (head: Uint8Array, at: number, bytes: readonly number[]): boolean =>
  head.length >= at + bytes.length && bytes.every((byte, index) => head[at + index] === byte);
const ascii = (head: Uint8Array, at: number, text: string): boolean =>
  starts(
    head,
    at,
    [...text].map((letter) => letter.charCodeAt(0))
  );

/** An ISO media file's brands (`ftyp`): the first, and the ones it says it is compatible with. */
function hasBrand(head: Uint8Array, wanted: readonly string[]): boolean {
  if (!ascii(head, 4, 'ftyp')) return false;
  const size = ((head[0] << 24) | (head[1] << 16) | (head[2] << 8) | head[3]) >>> 0;
  if (size < 16 || size > head.length) return false;
  for (let at = 8; at + 4 <= size; at += at === 8 ? 8 : 4) {
    if (wanted.some((brand) => ascii(head, at, brand))) return true;
  }
  return false;
}

/** A bitmap: `BM`, and a header of one of the sizes a bitmap's has. Two letters alone say too little. */
function isBmp(head: Uint8Array): boolean {
  if (!ascii(head, 0, 'BM') || head.length < 18) return false;
  const size = (head[14] | (head[15] << 8) | (head[16] << 16) | (head[17] << 24)) >>> 0;
  return [12, 40, 52, 56, 64, 108, 124].includes(size);
}

/** Whether `head` starts a picture this format shows: a PNG, JPEG, GIF, WebP, AVIF or bitmap. */
export function isImage(head: Uint8Array): boolean {
  return (
    starts(head, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) ||
    starts(head, 0, [0xff, 0xd8, 0xff]) ||
    ascii(head, 0, 'GIF87a') ||
    ascii(head, 0, 'GIF89a') ||
    (ascii(head, 0, 'RIFF') && ascii(head, 8, 'WEBP')) ||
    hasBrand(head, ['avif', 'avis']) ||
    isBmp(head)
  );
}
