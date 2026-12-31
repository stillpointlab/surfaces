// Browser entry: importing this registers the <md-preview> custom element.
//
// This is the tree-shakeable preview surface. It imports markdown rendering and
// the injectable renderer only — never `../editor/*` (ProseMirror) — so pages
// that only preview content don't pay for the full editor.
import './md-preview';

export { MdPreview } from './md-preview';
export { setPreviewRenderer, getPreviewRenderer, hasPreviewRenderer } from './render';
export type { PreviewRenderer, PreviewRenderOptions } from './render';
export type { FrontmatterRenderMode } from '../markdown/frontmatter';
export { setErrorHandler, setReporter } from '@stillpointlab/common-format';
