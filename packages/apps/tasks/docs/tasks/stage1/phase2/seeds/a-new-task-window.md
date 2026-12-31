---
column: in-progress
created: 2026-12-30T19:55:00-07:00
tags: [feature, board, backlog]
---

# A new task window for bugs, tweaks and seeds

Jamie, 2026-12-30: "a new task window that combines bugs, tweaks and seeds. Please add a seed for
that, it should have a radio group like button interface to allow for the selection of bugs, tweaks
or seeds, an optional title and then a field for adding in a markdown body for the seed using the
md-editor inline in the dialog."

It is the first work of phase 2, and is not started before that.

## What is there today

Read in the code on 2026-12-30.

- The backlog page has one button, "+ New seed" (`primaryCreateKind` in
  `src/element/tasks-backlog.ts`). A bug or a tweak cannot be started there. On a stage's board each
  phase offers "+ New" for every creatable kind.
- The dialog asks for a title and nothing else, and will not go on without one, because the title
  names the file (`cardSlug` in `src/cardOps.ts`). The body is written afterwards, in the editor.
- The `create-card` op carries a board, a title and a kind. It has no body.
- The app already loads `<md-editor>`, for the card editor pane.

## To settle

- The file's name when there is no title. The first heading or line of the body would do.
- Whether the window opens from a stage's board as well as from the backlog, and where its card then
  goes.
- What becomes of "+ New" for the other kinds (spike, brief, review, test).
- File names: the app writes `my_new_card.md`, and the cards here are named `my-new-card.md`.

## The other side

Context Manager checks the op against its own schema, so a body in the op needs a change there too,
with the move of its surfaces pin.
