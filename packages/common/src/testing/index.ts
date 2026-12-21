// The contract conformance suites: `describe` blocks a format runs inside its own
// vitest project to prove each element it ships honours the host contracts in
// ../contracts.ts. They assert only what the contract promises (readiness, set
// and read back, `content-change`, `readonly`, keymap modes, focus) and take a
// few hooks for what only the format knows: how to tell the content reached the
// DOM and how to perform one user edit. They use no fake timers, private fields
// or jsdom-specific stubs, so they pass unchanged under vitest browser mode.
//
//   import { describeEditorContract } from '@stillpointlab/common-format/testing';
//   describeEditorContract('sample-editor', { content: 'draft', edit: (el) => … });

export { describePreviewContract } from './preview';
export type { PreviewContractOptions } from './preview';
export { describeEditorContract } from './editor';
export type { EditorContractOptions } from './editor';
export { describeSaveKeepsFile } from './save';
export type { SavedEdit, SavedFile, SaveKeepsFileOptions } from './save';
export { describeUrlPreviewContract } from './url-preview';
export type { UrlPreviewContractOptions } from './url-preview';
export { describeBytesEditorContract } from './bytes-editor';
export type { BytesEditorContractOptions } from './bytes-editor';
export { defineSampleBytesEditor } from './sample-bytes-editor';
export type {
  SampleBytesAnswer,
  SampleBytesEditor,
  SampleBytesEditorOptions,
} from './sample-bytes-editor';
export { describeImagePreviewContract } from './image-preview';
export type { ImagePreviewContractOptions } from './image-preview';
export { describeDiffContract } from './diff';
export type { DiffContractOptions } from './diff';
export { describeRawViewContract, rawSurface, rawSwitch, rawText, viewChanges } from './raw-view';
export type { RawViewContractOptions } from './raw-view';
export { defineCodeEditorKeymapStub, describeKeymapModeContract } from './keymap';
export type { CodeEditorKeymapStub, KeymapModeContractOptions } from './keymap';
export { describeFormatDescriptor, knowsProblems } from './format';
export type { FormatDescriptorOptions } from './format';
export { describeAppElementContract } from './app-element';
export type { AppElementContractOptions } from './app-element';
export { contentChanges, mount, pending, settledBy } from './support';
export { expectNoHostileMarkup, hostile, HOSTILE_PAYLOAD } from './hostile';
export type { HostileOptions } from './hostile';
