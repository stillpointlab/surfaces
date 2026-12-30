---
created: 2026-12-30T15:36:00-07:00
tags: [host-contract, cm-integration, repertoire]
---

# Seed: Per-app CSP and external embed policy in `surfaces` hosts

## Idea

In Stage 1, `packages/hosts/local` adds `frame-src https://www.youtube-nocookie.com` to its shared
`PAGE_POLICY` so `@stillpointlab/songs-app` can render single-click inline YouTube embeds, while
Context Manager scopes or narrows `frame-src` similarly.

Revisit this later if other apps need different embed origins (e.g., Spotify embeds, Soundslice, or
other third-party players) — exploring whether `AppMeta` / `AppModule` should declare required
embed origins so hosts can grant `frame-src` per app route rather than globally.
