---
column: done
pr: 323
created: 2026-11-27T09:30:00-07:00
tags: [formats, feature, spike]
---

> Tech-spike working notes: capture the question, what you find, and where it points — enough that a
> brief can be distilled from it later. Keep it honest about uncertainty; link sources. The
> `column:` frontmatter above drives this file's card on the task board (absent for pooled spikes).

# Spike: a PDF signature that can be verified

## Question

Jamie, 2026-11-27, on [signing a PDF](../../../stage6/phase4/spikes/signing-a-pdf.md): "a signature
drawn on the page. we can add verifiable as a spike". So: what would it take for a surface to
show, check and make a digital signature on a PDF (a certificate and a hash over the file's
bytes, PAdES), which a reader can verify and which breaks if the file changes?

To answer:

1. **Reading comes first.** A document answers `getSignatures()` (who signed, why, when) and
   `getSignatureData(id)` (the bytes needed to verify one). Can the preview say "signed by …"
   from these alone?
2. **Verifying.** Can a signature be verified in the browser, against which certificates, and
   what may honestly be said when the chain of trust cannot be checked.
3. **Signing.** pdf.js does not sign. What does: a library in the browser, or the host. Each
   candidate is tried under both hosts' policies, as pdf.js was.
4. **Where the key is:** a file the person chooses, the browser's own store, a card or token,
   or a service. What may a page under our policies reach, and what must never pass through a
   host?
5. **The bytes.** What a signature needs of writing bytes, and what the
   [drawn signature](../../../stage6/phase4/spikes/signing-a-pdf.md)'s save must not do to a PDF
   signed this way.
6. **Context Manager:** whether its own record of a check-in says anything a signature should
   carry, or stands in for one.

## The short answer

- **Reading alone cannot say who signed.** pdf.js hands over what the file says about itself
  and checks nothing. A changed file reads the same as a good one.
- **Checking in the page works, and is small.** 238 lines over WebCrypto, no dependency,
  2.3 kB gzipped, a millisecond or two a signature. It gave the verdict `pdfsig` and `pkijs`
  gave on all 24 test signatures. pyHanko, stricter, differs only on what was added after
  signing.
- **It can prove "unchanged since signed". It cannot prove "signed by this person"** unless
  the app trusts someone who vouches for the certificate, and a page has no such list.
- **Signing has two parts.** The signature itself is easy in the page (105 lines, WebCrypto).
  Making the place for it in the PDF is the work: no library found does it rightly.
- **A key can stay in the browser and never be taken out.** But a key the page makes has no
  certificate from anyone.
- **pdf.js's own save, the drawn signature's, makes a strict reader reject an earlier digital
  signature.** The lenient reader still calls it valid.

## How it was run

On 2026-12-20, with `pdfjs-dist` 6.5.438, Node 24.21, Playwright's Chromium 159 and Firefox 159.
Nothing in the repository was changed.

- **Test certificates** made with OpenSSL 3.5.9: a root, an RSA 2048 signer and a P-256 signer
  under it, and a self-signed signer nobody vouches for. None is a real identity.
- **Three makers of signed PDFs:** `openssl cms` over a hand-written PDF (as the first spike
  did), pyHanko 0.38.2 over the PDF preview's own test files, and the spike's WebCrypto signer.
- **Three outside checkers:** poppler's `pdfsig` 26.01.0, pyHanko's validator, and `pkijs`
  4.0.1. pyHanko, `pkijs` and the spike's verifier were given the test root as trusted.
  `pdfsig` was not, and says "issuer isn't trusted" of every certificate under it.
- **Variants:** a byte changed inside the signed part; a page's content replaced by an update
  added after signing; a second signature; a file whose signature names somebody other than
  its certificate.
- **The lab:** a page served twice by a server of the spike's own, once under the local host's
  page policy and once under Context Manager's, copied from its `contentSecurityPolicy.ts`
  (with no asset origin and without the upgrade to HTTPS). It loads pdf.js and its worker,
  checks 23 signed files, makes keys, and signs a PDF. It listens for policy violations.

## Findings

### 1. Reading

`getSignatures()` returns one entry a signature, or `null` for a PDF with none (run). An entry
holds the field's name, the sub-filter, the byte range, and four things worth care:

| It gives                      | What it is                                                             |
| ----------------------------- | ---------------------------------------------------------------------- |
| `signerName`                  | The name the file's signature dictionary gives. Not the certificate's. |
| `signingTime`                 | The time the dictionary gives. The signer's own clock.                 |
| `coversWholeDocument`         | Whether the signed byte range runs to the file's end.                  |
| `modificationsAfterSignature` | How many updates were added after it.                                  |

- **It verifies nothing.** The file with a changed byte reads exactly as the good one.
- **`signerName` is not who signed.** pyHanko's files give none (`null`): PAdES leaves the name
  to the certificate. A test file names "The Queen of Sheba" over a signature every checker
  calls valid, made by the certificate of "Ada Example".
- `getSignatureData(id)` hands over the signed byte spans and the signature's bytes, padded
  with zeros to the room the file kept for them.

So from reading alone the preview can say "this PDF carries a digital signature", and how many.
It cannot say "signed by".

### 2. Verifying

**It can be done in the page.** The spike's verifier is a small reader for the signature's
structure and WebCrypto's `digest`, `importKey` and `verify`.

- 238 lines; 5.2 kB minified, 2.3 kB gzipped; no dependency.
- It hashes the signed spans, compares that to the digest in the signature, verifies the
  signature with the certificate's key, and walks the certificates up to a root it was given.
- It handles RSA (PKCS #1 v1.5) and ECDSA on P-256, P-384 and P-521, with SHA-256, 384 and 512.
- **Not handled:** RSA-PSS and Ed25519 keys, a signature with more than one signer, a
  timestamp's own check, revocation. It says "not handled" for those; it does not guess.

**It gave the outside checkers' verdict on all 24 signatures pdf.js lists in 23 files**, in
Node, and in both browsers under both policies with no policy violation.

| File                               | `pdfsig`              | pyHanko            | The verifier              |
| ---------------------------------- | --------------------- | ------------------ | ------------------------- |
| Signed, whole file (19 signatures) | valid                 | intact, valid      | digest and signature hold |
| A byte changed                     | digest mismatch       | not intact         | digest differs            |
| Self-signed (2)                    | valid, issuer unknown | valid, not trusted | holds, chain not trusted  |
| Content replaced after signing     | valid, not whole      | **rejected**       | holds, not whole          |
| The first of two signatures        | valid, not whole      | accepted           | holds, not whole          |

`pkijs` gave the same answer as the verifier on every one. It was asked twice a signature,
with the chain and without, and the two together took 7 to 8 ms in Chromium and 16 to 17 in
Firefox (the middle of 24). The verifier's one pass took 0.2 ms and 1 ms, and 2 at most.

In two of the 23 files a library had lost a signature (finding 3). There `pdfsig` lists 26
signatures in all, and the checkers did not always look at the same one.

**The two rows that differ are the hard part.** When something was added after a signature, the
signed bytes still verify. Whether what was added is innocent (a second signature) or not (a
page's content replaced) takes a comparison of the file before and after. pyHanko makes it.
pdf.js, `pdfsig` and the verifier only count that something was added.

**Against which certificates.** A page cannot reach the browser's or the system's trusted
roots, and a check of whether a certificate was withdrawn asks its issuer's server, which both
policies' `connect-src 'self'` refuses. So the lists PDF readers trust would have to be shipped
with the app or fetched by a host. Read, not run.

**What may honestly be said.** Four claims, each its own:

1. **"The signed part is unchanged."** Checked in the page, in full.
2. **"Nothing was added after."** From `coversWholeDocument`. When something was: "something
   was added after it was signed", and no more than that without a comparison.
3. **"The certificate names Ada Example."** Read from the certificate, never from `signerName`.
4. **"Ada Example is who signed."** Only with a root the app trusts. Without one: "nobody this
   app trusts vouches for that certificate."

And the time is the signer's own clock unless the signature carries a timestamp from a
service. None of the test files did.

### 3. Signing

Two parts, and they differ in cost.

**The signature itself** is 105 lines over WebCrypto, no dependency. It writes what PAdES asks
for (`ETSI.CAdES.detached`, with the attribute that names its certificate). `pdfsig` and
pyHanko both call its signatures valid, with an RSA key and a P-256 key. A PDF signed in the
page, in each browser under each policy, was saved back and both called it valid: four files.

**The place for it in the PDF** is the work. A signature needs a field, a dictionary with room
kept for the signature, and the byte range, added to the file's end. pdf.js writes none of it.

| Candidate                          | Licence      | Size, gzipped | What happened                                |
| ---------------------------------- | ------------ | ------------- | -------------------------------------------- |
| `@signpdf/placeholder-plain` 4.1.0 | MIT          | not measured  | Tried. Two faults, below.                    |
| `pdf-lib`                          | MIT          |               | Rewrites the file (the first spike). No.     |
| pyHanko 0.38.2                     | MIT          |               | Right every time. Python, so a host's alone. |
| `pkijs` 4.0.1 (the signature only) | BSD-3-Clause | 90 kB         | Verifies rightly. Not needed.                |
| `node-forge` 1.4.5                 | BSD or GPL-2 | 80 kB         | No ECDSA in its files. Not tried.            |

`@signpdf/placeholder-plain`, with the spike's signer filling the place:

- **Six of the preview's test PDFs: right.** Each result starts with the original's bytes, and
  both checkers call it valid.
- **A PDF with a cross-reference stream: refused** ("Expected xref at NaN"). They are common
  in PDFs written since PDF 1.5. None of the six above has one. pyHanko signed the same file
  rightly.
- **A PDF already signed: a signature goes missing**, in both files tried. Its field takes the
  first one's name. `pdfsig` still lists two signatures. pdf.js and pyHanko each list one, and
  in one of the files not the same one.
- It works on Node's `Buffer`.

So signing in a surface needs a writer of our own for the place: one that reads both kinds of
cross-reference, finds the catalogue, the form and a page, adds its objects and a
cross-reference section of the file's own kind, and refuses what it cannot read. **Not
written.** It is the larger part of a build.

### 4. Where the key is

| Where                                   | Result                                                                         |
| --------------------------------------- | ------------------------------------------------------------------------------ |
| A key file, PKCS #8, not encrypted      | Run. Imported so that it cannot be taken out again; signed.                    |
| A `.p12` or `.pfx`, or an encrypted key | Not run. WebCrypto does not read them; a parser is needed.                     |
| A key the page makes                    | Run. Cannot be taken out (`InvalidAccessError`). No certificate.               |
| The browser's store (IndexedDB)         | Run. Put in and read back in one visit, still usable. A later visit not tried. |
| A passkey                               | Not run. Read: it signs the browser's own data, not bytes a page chooses.      |
| A card or token                         | Not run. Read: no page can reach one. The local host's program could.          |
| A service                               | Not run. A page would send the hash through its host (`connect-src`).          |

- **The honest key is the one in a file a person was issued.** That is nearly always a `.p12`
  with a passphrase, which is the case not run.
- **A key the page makes is a trap.** It signs, and readers say "issuer unknown". It proves the
  file is unchanged since this browser signed it, and nothing about who. The page had to make
  its own certificate for it.
- **What must never pass through a host:** the private key and its passphrase. With the
  signature made in the page, only the signed PDF's bytes go to the host. On Context Manager
  that is a rule with no exception. The local host is the person's own machine, where a signer
  beside it is arguable, and is not proposed.

### 5. The bytes

- **A signature is added to the end.** Every signed file here starts with the original's
  bytes, whichever maker made it.
- **It asks nothing new of writing bytes.** A signed PDF is new bytes for a file, which the
  bytes editor's contract already carries (`getBytes`, read).
- **Room is kept before the size is known.** With 8,192 bytes kept, a file grows by about
  17 kB. The signatures here were 1.9 to 2.3 kB with their chain. A timestamp adds to that:
  not measured.

**What the drawn signature's save must not do.** The first spike found pdf.js's save adds to
the end and `pdfsig` still calls an earlier signature valid. Run again here on two signed
files, with a free-text annotation standing in for the drawn one and pyHanko beside it:

| Reader   | After pdf.js's save added an annotation                   |
| -------- | --------------------------------------------------------- |
| `pdfsig` | valid, "not total document signed"                        |
| pdf.js   | `modificationsAfterSignature: 1` (one of the two read)    |
| pyHanko  | **rejected**: "unexplained" changed objects after signing |

So the save keeps the signed bytes and a strict reader still refuses the result. The
[drawn signature's seed](../../../../../packages/formats/pdf/docs/tasks/unassigned/seeds/a-drawn-signature-on-a-pdf.md) warns and
lets the person go on. Its words should say a reader may call the earlier signature broken.
The order that works is to draw first and sign digitally last.

### 6. Context Manager

Read at a checkout of `2a83d223`, its decision record on hash-chained entries. Nothing in
Context Manager was changed.

- An entry wraps a claim (a proposal of exact bytes is one kind) with who Context Manager saw
  submit it, and is named by a hash. Its plan is "chain immediately, sign later".
- **Neither stands in for the other.** An entry is Context Manager's word, checked inside it.
  A PDF's signature travels in the file and is checked by anyone, with no Context Manager.
- **A signature need carry nothing from a check-in.** A signed PDF checked in is a file's
  bytes like any other.
- Its rule fits finding 2: "Signature material CM cannot verify is kept as data and never
  labelled verified."

## Recommendation

1. **Show and check first, in the PDF preview.** It is small, read-only and has no
   dependency: a line that says the PDF is digitally signed, and what was checked, in the four
   claims' words. It never shows `signerName` as the signer. It is the
   [seed](../../../../../packages/formats/pdf/docs/tasks/unassigned/seeds/a-pdfs-digital-signatures-shown-and-checked.md) this spike
   leaves.
2. **Ship no list of trusted roots at first, and say so.** The line stops at "the certificate
   names …; nobody this app trusts vouches for it". A list is a promise to keep it current.
3. **Signing waits for the PDF editor**, where Jamie placed the drawn signature. It needs the
   writer for the place and a reader for `.p12` files. Each wants its own spike or spec.
4. **Take neither `pkijs` nor `@signpdf`.** The first is 90 kB for what 2.3 kB does. The
   second loses a signature.
5. **Do not offer a key the page makes.**

## For Jamie

1. Is showing and checking worth a build before signing exists? Recommended: yes, as the seed.
2. Trusted roots: none and say so (recommended), a shipped list, or a check by the host?
3. When signing is built, which key first? Recommended: a `.p12` file the person chooses.
4. The drawn signature's warning: strengthen its words as finding 5 says? Recommended: yes.

**Deferred 2026-12-21 (Jamie), not ruled.** Signing a PDF, drawn or digital, goes "way back on
the back burner", to "revisit if I get any clients that ask for it": it "feels like a can of
worms", and the image editor has since been the first editor of a binary file. Both seeds are at
the bottom of the pool with his words.

## Not checked

- **Safari, and any reader a person would use:** Adobe's, Preview on a Mac, a browser's own.
  Adobe's is the one whose verdict people mean by "valid".
- **A real certificate from a real authority**, a `.p12`, a timestamp, revocation, the
  long-term forms of PAdES.
- A certified PDF's permissions, past what the first spike found. An encrypted PDF.
- A large PDF: every test file was under 35 kB, so the time to hash one is not known.
- A key kept in the browser across a restart.
- The spike's verifier and signer are trial code with no tests of their own.

## References

- [Signing a PDF](../../../stage6/phase4/spikes/signing-a-pdf.md), the spike on a drawn
  signature, which this one was part of until Jamie's ruling.
- `pdfjs-dist`: `types/src/display/api.d.ts` (`getSignatures`, `getSignatureData`).
- `packages/hosts/local/src/server/page.ts` (`PAGE_POLICY`); Context Manager's
  `src/routers/_middleware/contentSecurityPolicy.ts` and `docs/adr/0033-hash-chained-receipts.md`.
- The scripts, certificates and 32 PDFs are not kept in the repository: `verify-own.mjs`,
  `sign-own.mjs`, `lab.js` and the rest, under `~/.cache/claude-scratch/pdf-verify` on the
  machine this ran on.
