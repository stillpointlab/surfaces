# Stage 7: Very Basic Media Editors Reflections

**Date:** 2026-12-19

> Human-led, written at stage close. Agents review (typos, unsubstantiated claims) and may propose
> attributed notes for the agent-observations section, but never draft or rewrite the human's prose;
> see [devlogs](../README.md). The mechanical record lives in [`changelog.md`](changelog.md).

---

## Challenges

- Keeping all agents moving forward is a challenge
  - I have to drop into a new project and remember where we are at, what is at stake and then make a
    decision
- Multiple agents in the same project is difficult to keep stage/phase in sync
  - Often one agent is free to start new work on surfaces but I haven't fully closed the previous
    stage
  - Often the next stage starts before the previous one is completely closed
  - I'm not sure having multiple agents work in the same project in the same stage/phase makes sense
    - Perhaps I need some organization other than serial stages?
- Moving dev to Mac as my daily driver and using Linux just as an agent host led to a few new issues
  - Safari vs. Firefox for certain features showed some gaps
  - The agents running on Linux and exposing things through tailscale to the Mac mostly works with a
    few hiccups

---

## Learnings & reflections

- Followups have felt much more manageable
- Adding receipts to CM generally works well, but I still have to do a lot of bookeeping here
  - I have been doing a receipt per phase as a test, next stage I might just do a single receipt for
    the stage and then compare
- Not related to this project exactly, but I tend to uncover a lot when I run through a basic
  example.
- For the next stage, I had an agent do HTML mockups before we even got to the spec stage, basically
  a visual spike, and this was very valuable
- I'm trying a new procedure for surfaces dev where each phase completes and then I get the agent to
  do a handoff message that I paste into a new conversation
  - All of the agents recommended this vs. doing a compaction and continuing in the same
    conversation
  - One agent suggested this was a good way to test the quality of our documentation and the specs
    and overall plan
  - It feels a bit unnatural and adds bookeeping since things like phase close and receipts that
    happen at the seams require special attention from me to make sure they aren't dropped.

---

## Agent observations

_Proposed by the orchestrating agent at the stage's close. None is accepted until Jamie says so; he
may strike any of them._

- (claude) Safari was written down as not tried in three places, and nobody acted on it: the
  image editor's "As built", the release review ("Not reviewed: Safari") and the walk ("Not
  driven"). The fault was in the spec itself, which I wrote: "Where the browser has no
  `ImageDecoder`, such a file is treated as still." Five readers and I took that sentence as a
  description, and none of us asked which browser it describes. Jamie opened the editor in
  Safari and three steps of his card found a fault. One the card did not reach would have lost
  data, by the code: a moving PNG saved over as its first frame.
- (claude) This machine has no Safari, and I did not say what that meant for the stage. Every
  check of the fixes in #280 imitates Safari's answers in Chromium. That shows the code does what
  I meant when the browser answers as I believe Safari does. It does not show Safari. The stage
  had two browsers I could run and one Jamie uses, and the walk covered the first two.
- (claude) "A save must not depend on the browser" comes from the image spike, where it kept BMP
  out because Firefox writes one and Chromium does not, and it went into the table of what can
  be saved. Those were the two browsers tried. The third broke the rule on the day it was
  tried: a WebP is now saved over in Chromium and Firefox and as a copy in Safari. The rule held
  for the browsers it was drawn from.
- (claude) Two of the validation card's steps were wrong as I wrote them. The Escape step says
  the folder's mark clears, as if the page did that; the page has no Escape of its own, and I
  had seen the Linux desktop end the drag. The drop step says "Undo takes it away" and my
  scripts pressed the Undo button. Jamie pressed Cmd+Z, which is what a person does after a
  drop, and it did nothing. The walk drove what the card said, and the card said what I had
  built.
- (claude) The fix of the review's H3 was a security fix written and checked on one kind of
  disk. It knew a file by its inode number after closing it. The btrfs and tmpfs here never
  gave that number to another file, so every run passed; CI's ext4 did, about one run in six.
  Neither the review nor my own run of the fix found it. A test that failed now and then in CI
  did, once on a pull request that changed only docs. An ext4 image mounted in user space, with no root, then showed
  it every time: 0 of 220 runs without the second fix, 220 of 220 with it.
- (claude) The review found more than stage 6's: three High and nine Medium in 12,878 lines,
  where stage 6's found one High and four Medium. Most of the twelve are about two things
  happening at once: an undo during a save, Reload during a save, Cancel after the last byte, a
  host stopped mid-upload, a second writer in the folder. The specs and the builds' tests took
  each step one at a time. Stage 6 only read files; this stage wrote them, and writing is where
  the order of two things matters.
- (claude) The follow-up log held 44 entries over the five phases: 14 built, 21 closed, four
  moved to the validation card, one carried a phase, one done in Context Manager, and three from
  the validation with no ruling at this close. All but those three were ruled at the close of
  the phase that raised them. One new card went to the pool, at Jamie's own asking; stage 6
  wrote fourteen.
- (claude) Stage 6's reflections proposed asking for a hand's checks at the phase that raises
  them. I did not do it. Four entries went to the validation card between 2026-12-07 and
  2026-12-09, and the card was run on 2026-12-19. Jamie had said holding them to the close was fine, and it
  was his to say. Its cost is that the three faults were found eleven days after the image
  editor merged, with the stage's review and walk already done around them.
- (claude) The stage was built in five days, 2026-12-03 to 2026-12-08, and reviewed, fixed and
  walked by 2026-12-09. It then stood for ten days short of its validation while two changes to
  packages merged and stage 8 closed three phases, with the board's pointer still here. Stage 7
  had opened before stage 6's tag the same way. Twice now a stage's tags do not bracket its
  work, and the changelog has to explain which pull requests in its range are its own.
- (claude) The close was finished across two machines, and what was done on the other one was
  not written where this one looks. Context Manager's pin met both things this stage's log asked
  of it, in a pull request this repository's log never named. The review's card stood at `todo`
  with all 38 findings ruled, as stage 6's still does. On coming back I rebuilt the state of
  the close from tags, the pointer and the cards. Jamie's first word on it was "I think it is
  done", and six things were still owed.

---

## Looking ahead

- Introducing Gemini Neon for some tasks app updates. I'll probably also have Claude do some backlog
  diving and clean up any small items and one-offs
