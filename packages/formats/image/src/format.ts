// The `./format` entry: which paths this format opens and how a host mounts it
// (see `FormatDescriptor` in common). Importing it defines no element: `load()`
// is the package's `./preview` or `./editor` entry, each kept by the build as its
// own file (splitting is on). The editor is an editor of the file's bytes, given
// the URL the preview is given.
import { fileNameOf } from '@stillpointlab/common-format/format';

import { isImage } from './knows';

import type { UrlPreviewElement } from '@stillpointlab/common-format';
import type { FormatDescriptor } from '@stillpointlab/common-format/format';

export const imageFormat: FormatDescriptor = {
  id: 'image',
  // Context Manager's image extensions at e82fd321, so both hosts class a path
  // the same way.
  opens: ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.avif', '.bmp', '.svg'],
  // A file under another ending, or none, is this format's by its first bytes.
  knows: isImage,
  needs: 'url',
  preview: { tag: 'image-preview', load: () => import('./preview/index') },
  editor: { tag: 'image-editor', load: () => import('./editor/index') },
  /** The URL is the source; the file's name is the preview's alternative text, or the editor's label. */
  apply(element, file) {
    (element as UrlPreviewElement).setSource(file.url ?? '', fileNameOf(file.path));
  },
};
