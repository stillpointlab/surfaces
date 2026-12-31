---
created: 2026-12-31T14:35:00-07:00
tags: [apps, code]
---

# Context Manager drops some Markdown formatting

A quote in a card's preview shows in Context Manager as a plain paragraph. Its HTML cleanup list leaves
the tag out, wherever it shows Markdown: chat messages, document previews, claim review, public and
library pages, and cards. The local host has a list of its own and shows the quote.

Jamie, 2026-12-31: "yes, making things uniform across projects is good. my only concern is if the
stripping in CM was done for safety reasons since it is a public project. As long as we aren't removing
or lessening security this is work we should do".

## Required

**Context Manager's security is not lessened** (Jamie's condition, above). In practice:

- The shared list starts from Context Manager's strict list, not from the local host's looser one. Only
  the formatting tags below are added, with the attributes they need.
- Scripts, event handlers, `javascript:` links, `style`, `id`, forms and frames stay blocked.
- Tests cover both sides: everything the renderer makes from Markdown gets through, and hostile markup
  does not. They run against both sanitizers Context Manager uses.
- Context Manager's pull request has a security review before Jamie merges it.

## What is there

Read in the code on 2026-12-31, and tried by running samples through each list.

Every place uses one renderer, `renderMarkdown` in `@stillpointlab/md-format`. It leaves raw HTML in the
Markdown as text, and does not sanitize what it makes. Each host does that:

| Host                                                          | Sanitizer                                               | List                                                        |
| ------------------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------- |
| Context Manager, `src/shared/utils/sanitize.ts`               | `sanitize-html` on the server, DOMPurify in the browser | Its own, by hand                                            |
| The local host, `packages/hosts/local/src/client/markdown.ts` | DOMPurify                                               | DOMPurify's HTML profile, less forms, `<style>` and `style` |

The editor builds its document from the same parser and has no such step.

| Markdown                        | Context Manager                     | Local host |
| ------------------------------- | ----------------------------------- | ---------- |
| Quote                           | Plain paragraph                     | Kept       |
| Heading, level 4 to 6           | Bare text                           | Kept       |
| Horizontal rule                 | Gone                                | Kept       |
| Strikethrough (`<s>`)           | Plain text                          | Kept       |
| Numbered list that starts at 3  | Starts at 1 (`start` is dropped)    | Kept       |
| Table column alignment          | Lost                                | Lost       |
| Link title, code block language | Kept in the browser, not the server | Kept       |

## Was it for safety?

Nothing found says so, in the code, its comments, the commit messages, the decision records or the
security reviews.

- Until 2025-06-12 Context Manager used `sanitize-html`'s default list plus images. That list allows
  quotes, all the headings, rules and `<s>`.
- [bdfe0d13](https://github.com/stillpointlab/context-manager/commit/bdfe0d13) replaced it with a short
  list shared by server and browser. Its message does not mention leaving anything out.
- Tables had been lost too, and
  [came back a month later](https://github.com/stillpointlab/context-manager/commit/3ec5848f).
- Its stylesheet still has styles for quotes, rules and the smaller headings.

That it was an oversight is inferred. What does matter for safety is that there is a short list of what
is allowed, and that it has no `style`, `id`, form or frame. The security review of 2026-07-02 counts
the allowed list as a strength.

## Direction

- One list, as data, in `md-format` beside the renderer. Both hosts use it. Context Manager adds only its
  citation tag and attributes. Each host keeps its own sanitizer and its own handling of links.
- Added to Context Manager's list: `blockquote`, `h4`, `h5`, `h6`, `hr`, `s`, and `start` on `ol`.
- **Column alignment needs care.** The renderer writes it as `style="text-align:…"`, and `style` stays
  blocked. One way is for the renderer to write `align` on `th` and `td`, allowed only as `left`,
  `center` or `right`. If that cannot be done narrowly, alignment is left out.
- The local host's list gets shorter. Check that its previews lose nothing the renderer makes.

To settle in a spec: how one list serves both sanitizers, and whether the server and browser should
agree on link titles and code languages.

Small to medium: a pull request here, then one in Context Manager with the pin.

Not in this card: the two near-identical copies of the Markdown stylesheet, one in each repository.
