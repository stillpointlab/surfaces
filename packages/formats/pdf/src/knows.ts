// How the pdf format knows its own files by their first bytes (`knows` on its
// descriptor; see `FormatRegistry` in common). No DOM, and nothing of pdf.js.

const MARK = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-

/**
 * Whether `head` starts a PDF: `%PDF-` at its first byte. A reader forgives a
 * header some way in; a file is told here only by one where it belongs.
 */
export function isPdf(head: Uint8Array): boolean {
  return head.length >= MARK.length && MARK.every((byte, at) => head[at] === byte);
}
