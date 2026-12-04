# Stage 6: Media Previews Reflections

**Date:** 2026-12-04

---

## Challenges

- Validation at stage end still takes a lot of time
  - Cross-platform is a bit of a challenge here

---

## Learnings & reflections

- Addressing followups early and often is important but I have to be careful about seed generation.
  - (claude) Counted from the [follow-up log](followups.md) and from git since `stage5-complete`:

    | Phase                                  | Entries | Built  | Closed | Looked into, no change | Made a seed | Carried |
    | -------------------------------------- | ------- | ------ | ------ | ---------------------- | ----------- | ------- |
    | 1 (opening, streaming spike, token)    | 3       | 3      | 0      | 0                      | 0           | 0       |
    | 2 (groundwork)                         | 10      | 7      | 2      | 0                      | 0           | 1       |
    | 3 (audio, video, HLS)                  | 14      | 6      | 6      | 1                      | 0           | 1       |
    | 4 (PDF)                                | 18      | 4      | 10     | 1                      | 0           | 3       |
    | 5 (Context Manager adopts)             | 9       | 1      | 5      | 0                      | 2           | 1       |
    | 6 (the close: review, walk, the spike) | 15      | 8      | 3      | 0                      | 4           | 0       |
    | **Total**                              | **69**  | **29** | **26** | **2**                  | **6**       | **6**   |
    - Counted before the validation's own three entries were logged on 2026-12-04; those are
      not ruled yet.
    - 63 of the 69 were ruled at the close of the phase that raised them. Stage 5's close had 72 to
      drain.
    - Of the six carried, phase 2's was built in phase 3. The other five went to the validation
      card. Four are answered there; the iPhone is left.
    - The limit of three carried was passed twice, by Jamie's word: four stood after phase 4 and
      five after phase 5.
    - Fourteen new seed cards in the stage: five at its opening, six out of the follow-up log, and
      three from elsewhere in it. One was built in the stage (the root entries), one is stage 7's
      theme, and twelve are in the pool.
    - The pool held 58 cards at stage 5's close and holds 66 now, two of the new ones from stage
      7's opening.
    - The "Made a seed" column and the six cards from the log are not the same six. Two of the
      column's entries made no new card here (one is Context Manager's, one added to a seed that
      existed), and two cards came from entries counted as built or closed.

- Less contention with Context Manager work this stage. Most of the works was done in surfaces and
  merged into CM at the end.

---

## Agent observations

_Proposed by the orchestrating agent at the stage's close. None is accepted until Jamie says so; he
may strike any of them._

- (claude) The drain at each phase's close did what stage 5's reflections asked for. The close's
  own log was fifteen entries, where stage 5's close had 72 to drain. The release review also found
  less than stage 5's: one High where that one found five. One stage is too few to say the drains
  are why.
- (claude) Every entry carried to the validation was a check no script can make: the browser's find
  bar, a hand's drag, the feel of 3,000 pages, an iPhone, production behind CloudFront. The limit
  of three held back work put off. It did not hold these back, and they all landed on the
  validation card at the end. Three of them needed only the built host and a hand. Asked for at
  phase 4's close, they are a few minutes there, and the validation at the end is shorter by them.
- (claude) A seed is the ruling that costs least at the moment it is made, and I offered it often.
  Nothing takes a card out of the pool but a stage's opening, so the pool grows by whatever a stage
  writes. Reading the stage's new cards once at its close, and closing those nobody would pick up,
  is a step the close does not have.
- (claude) The validation found what my scripts were not looking for. The walk's one failing step
  was a scripted fast drag over a PDF's text. By hand the drag works, and Jamie found something
  else: a drag through empty space takes only the letters the pointer passes over. On `count.pdf`
  my script looked at the first page and the notice and no further, and the card I wrote said the
  file holds one page. He scrolled, and the second page looks the same as the first.
- (claude) The stage's first five phases closed in four days, 2026-11-25 to 2026-11-28. Its close
  began on 2026-11-28 and is not yet tagged on 2026-12-04. In it were the review and its fixes,
  three walks, Context Manager's hardening, the spike on writing bytes with its ten questions, and
  stage 7's opening beside them. I opened threads in that week faster than they closed, and
  Jamie's rule to close them one at a time came from it.
- (claude) The spike on writing bytes changed the next stage's order. I had put the signature
  first. Jamie asked for its scope and chose the image editor. The order was settled on the
  spike's card, before any spec was written.
- (claude) Leaving Context Manager to one phase and one pin had a cost that showed once. Its
  hardening moved repository images to the bytes route and was merged before any browser had shown
  a picture there. I wrote that check at the pin's walk, the stage's last step. It passed in both
  browsers; had it not, that is where the fix would have begun.
- (claude) Mistakes of mine at the close: I ran sections of the walk while CI was busy on the
  shared machine, having printed the check and not waited on it. A log entry about pdf.js's
  measuring canvas was wrong as I wrote it, and Jamie ruled on it before I had checked. Two
  failures in the third walk were faults in my own new step, not in the host. A card said twenty
  files where the change held nineteen.

---

## Looking ahead

- Decided to continue with binary editors, starting with a basic image editor
