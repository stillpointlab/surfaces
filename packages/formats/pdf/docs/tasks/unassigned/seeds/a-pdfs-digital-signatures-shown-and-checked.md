---
created: 2026-12-20T02:27:00-07:00
tags: [formats, feature]
---

# A PDF's digital signatures, shown and checked

The PDF preview says when a PDF carries a digital signature, and what it could check of it. From
the spike on
[a PDF signature that can be verified](../../../../../../../docs/tasks/stage8/phase7/spikes/a-pdf-signature-that-can-be-verified.md),
which ran a trial of the check in both browsers under both hosts' policies. Not ruled: the spike
puts whether to build this to Jamie.

## What it would do

- A line when `getSignatures()` returns any: "Digitally signed", and how many.
- For each signature, what was checked, in words that claim no more than that:
  - **the signed part is unchanged**, or it is not;
  - **nothing was added after**, or something was (and no judgement of what);
  - **the name on its certificate**, never the name the file gives for itself;
  - **who vouches for that certificate**: at first, nobody this app trusts, said plainly.
- A signature it cannot read (a kind of key it does not handle) says so. It never guesses.
- Read-only. A preview does not write.

## What the spike found that shapes it

- pdf.js verifies nothing: a changed file reads exactly as a good one, and the name it hands
  over is the file's own word. A test file names one person over a valid signature by
  another's certificate.
- The check is small: 238 lines over WebCrypto in the trial, 2.3 kB gzipped, no dependency, a
  millisecond or two a signature. It gave `pdfsig`'s and `pkijs`'s verdict on all 24 test
  signatures.
- When something was added after a signature, only a comparison of the file before and after
  says whether it matters. The trial does not make one, and neither does pdf.js.

## Open

- Trusted roots: none, a shipped list, or a check by the host. The spike recommends none at
  first.
- Kinds not handled in the trial: RSA-PSS and Ed25519 keys, more than one signer in a
  signature, a timestamp's own check, revocation.
- Where the line sits in the preview, and its words. Jamie's.
- Safari, and a file from a real authority: neither was tried.

## Deferred (Jamie, 2026-12-21)

"I think I want to defer pdf signing for now since it feels like a can of worms. My original
idea was just to drop in a signature without digital signing, not try to do a full secure
docusign kind of flow. But even dragging a signature image onto a signed line isn't really MVP
for me. I thought that might be a really easy first binary file edit candidate but now we have
the basic image editor so there is no urgency here. Let's throw this one way back on the back
burner and revisit if I get any clients that ask for it"

So this is at the bottom of the pool, with the other PDF signature seed, until a client asks.

The spike's four questions (whether to build this before signing, trusted roots, which key
first, the drawn signature's warning) were put to him the same day and are not ruled.
