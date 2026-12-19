// The editor's own history over one source: each step a whole net transform, so
// an undo is the transform before it, and "unsaved" is the transform now against
// the one last given or saved. A save marks the transform it wrote and is not a
// step: the history goes on past it. Functions of numbers only, with no DOM.

import { identity, sameTransform, type Transform } from './transform';

export class Edits {
  private readonly steps: Transform[];
  private at = 0;
  private clean: Transform;

  constructor(width: number, height: number) {
    this.clean = identity(width, height);
    this.steps = [this.clean];
  }

  /** The transform now. */
  get current(): Transform {
    return this.steps[this.at];
  }

  /** Whether the transform now is not the one last given or saved. */
  get dirty(): boolean {
    return !sameTransform(this.current, this.clean);
  }

  get canUndo(): boolean {
    return this.at > 0;
  }

  get canRedo(): boolean {
    return this.at < this.steps.length - 1;
  }

  /**
   * Make `next` the transform now, as one step, dropping what could be redone.
   * A transform the same as the one now is no step, and answers false.
   */
  push(next: Transform): boolean {
    if (sameTransform(next, this.current)) return false;
    this.steps.splice(this.at + 1, Infinity, next);
    this.at += 1;
    return true;
  }

  /** Back one step; false with nothing to undo. */
  undo(): boolean {
    if (!this.canUndo) return false;
    this.at -= 1;
    return true;
  }

  /** On one step; false with nothing to redo. */
  redo(): boolean {
    if (!this.canRedo) return false;
    this.at += 1;
    return true;
  }

  /**
   * The file now holds `saved`: the transform a save read, which may not be the
   * one now (an edit or an undo made while it was on its way). It is the clean
   * one from here, and `dirty` says whether the transform now differs from it.
   */
  markSaved(saved: Transform): void {
    this.clean = saved;
  }
}
