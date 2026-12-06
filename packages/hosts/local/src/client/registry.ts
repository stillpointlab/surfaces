// Which format opens a path: the eight descriptors and the host's SVG, in order,
// with code as the fallback for a text file nothing matched. Order matters: code
// opens `.md` too, so md comes first, and the image format opens `.svg` too, so
// the SVG's own descriptor comes before it. Importing the descriptors defines no
// element and loads no engine; each format's elements load when a file of that
// kind opens.

import { audioFormat } from '@stillpointlab/audio-format/format';
import { codeFormat } from '@stillpointlab/code-format/format';
import { createFormatRegistry } from '@stillpointlab/common-format/format';
import { imageFormat } from '@stillpointlab/image-format/format';
import { mdFormat } from '@stillpointlab/md-format/format';
import { pdfFormat } from '@stillpointlab/pdf-format/format';
import { sheetFormat } from '@stillpointlab/sheet-format/format';
import { videoFormat } from '@stillpointlab/video-format/format';
import { xmdlFormat } from '@stillpointlab/xmdl-format/format';

import { installMarkdownRenderer } from './markdown';

import type { PreviewElement } from '@stillpointlab/common-format';
import type { FormatDescriptor, FormatRegistry } from '@stillpointlab/common-format/format';

/** The code format's name for XML (`.xml`), which an SVG's source is. */
export const SVG_LANGUAGE = 'XML';

/**
 * An SVG, composed by the host from two formats: `image`'s preview, given a URL,
 * shows the picture, and `code`'s editor, given the file's text, edits its
 * source with XML's highlighting. `apply` tells the two by what the file
 * carries. A rename keeps the `.svg` ending under this descriptor, so the
 * editor's language never changes and there is no `applyPath`.
 */
export function svgFormatOf(image: FormatDescriptor, code: FormatDescriptor): FormatDescriptor {
  if (!code.editor) throw new TypeError(`format "${code.id}" has no editor for an SVG's source`);
  return {
    id: 'svg',
    opens: ['.svg'],
    needs: 'url',
    preview: image.preview,
    editor: { ...code.editor, needs: 'text' },
    apply(element, file) {
      if (file.text === undefined) {
        image.apply(element, file);
        return;
      }
      element.setAttribute('language', SVG_LANGUAGE);
      (element as PreviewElement).setContent(file.text);
    },
  };
}

export const svgFormat = svgFormatOf(imageFormat, codeFormat);

export function createHostRegistry(): FormatRegistry {
  return createFormatRegistry(
    [
      mdFormat,
      xmdlFormat,
      sheetFormat,
      svgFormat,
      imageFormat,
      audioFormat,
      videoFormat,
      pdfFormat,
      codeFormat,
    ],
    {
      fallback: codeFormat,
    }
  );
}

/** What must be in place before a format's element mounts: md's sanitizing renderer. */
export function prepareFormat(format: FormatDescriptor): Promise<void> {
  return format.id === mdFormat.id ? installMarkdownRenderer() : Promise.resolve();
}
