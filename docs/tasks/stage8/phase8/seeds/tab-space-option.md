---
column: in-progress
pr: 340
title: 'Code editor: tab/space option'
tags: [feature, formats, quick-win]
created: 2026-08-11T22:06:12-07:00
---

- allow user to insert spaces instead of tabs as an option (tab expand)
- Moved from Context Manager's backlog pool, 2026-11-10.

A spec was written on 2026-12-20 and built the same day
([#340](https://github.com/stillpointlab/surfaces/pull/340)):
[tabs or spaces in the code editor](../specs/tabs-or-spaces-in-the-code-editor.md). It found that
the editor indented with two spaces everywhere and never typed a tab, so what was missing was the
other half: a file indented with tabs. The editor now indents a file the way the file is
indented, with no control for it, on Jamie's word.
