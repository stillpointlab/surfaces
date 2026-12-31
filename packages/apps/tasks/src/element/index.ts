/// <reference lib="dom" />

// The tasks app's elements: `<spl-task-board>`, which takes a board (or stage)
// state and asks its host for ops by path, `<spl-tasks-nav>`, the stage/phase
// tab strip, and `<spl-tasks-filter>`, the collapsible boolean tag filter (see
// the README's Element section). The create form is its own entry,
// `./create-element`, so a page that only shows a board does not load it.
export type { RelatedCardHref } from './card-expansion.js';
export { BACKLOG_SUMMARY_EVENT, TasksBacklog } from './tasks-backlog.js';
export type { TaskBacklogSummary } from './tasks-backlog.js';
export {
  BOARD_SUMMARY_EVENT,
  CARD_CONTENT_REQUEST_EVENT,
  CLOSE_REQUEST_EVENT,
  EDIT_CARD_EVENT,
  TaskBoard,
} from './task-board.js';
export type {
  BoardNavContext,
  TaskBoardCheckinRequest,
  TaskBoardOps,
  TaskBoardSummary,
} from './task-board.js';
export { FILTER_CHANGE_EVENT, PHASE_FILTER_CHANGE_EVENT, TasksFilter } from './tag-filter.js';
export type {
  TasksFilterChangeDetail,
  TasksFilterPhaseOption,
  TasksPhaseFilterChangeDetail,
} from './tag-filter.js';
export type { TagFilterGroup, TagFilterNode, TagFilterTerm } from '../tagFilter.js';
export { NAVIGATE_EVENT, RELOAD_REQUEST_EVENT, TasksNav } from './tasks-nav.js';
export type {
  TasksNavCloseCandidate,
  TasksNavCurrent,
  TasksNavLinks,
  TasksNavOps,
  TasksNavState,
} from './tasks-nav.js';
