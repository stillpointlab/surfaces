/// <reference lib="dom" />
// The tasks app's shell: `<spl-tasks-app>`, the page around the board and the
// tab strip (the app contract's `AppShellElement`; see the README's Shell
// section). It registers the two elements it lays out.

export {
  CardEditorPane,
  EDITOR_CLOSE_REQUEST_EVENT,
  EDITOR_CONFLICT_RESOLVE_EVENT,
  EDITOR_DIRTY_CHANGE_EVENT,
  EDITOR_EXPAND_TOGGLE_EVENT,
  EDITOR_PUSH_REQUEST_EVENT,
  EDITOR_SAVE_REQUEST_EVENT,
} from './card-editor-pane.js';
export type {
  CardEditorChrome,
  CardEditorConflictResolveDetail,
  CardEditorLayout,
  CardEditorMeta,
  CardEditorPrState,
  CardEditorPushDetail,
  CardEditorSaveDetail,
  CardEditorTab,
} from './card-editor-pane.js';
export {
  DEFAULT_SPLIT_PERCENT,
  MAX_SPLIT_PERCENT,
  MIN_SPLIT_PERCENT,
  NAVIGATE_EVENT,
  SPLIT_BREAKPOINT_PX,
  TasksApp,
} from './tasks-app.js';
export type { TasksNavigate, TasksSyncNotice, TasksSyncNoticeTone } from './tasks-app.js';
export { RELOAD_REQUEST_EVENT } from '../element/tasks-nav.js';
export type { TaskBoardCheckinRequest, TaskBoardOps } from '../element/task-board.js';
export type { TasksNavOps } from '../element/tasks-nav.js';
export type { TasksPageExtras } from '../pages.js';
