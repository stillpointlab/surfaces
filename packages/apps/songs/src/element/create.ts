/// <reference lib="dom" />
// `./create-element`: `<spl-songs-create>`, the songs app's create form.
// Its own entry, apart from `./element`, so a host loads it only when creating
// a songs space.

export { CREATE_VALIDITY_EVENT, SongsCreate } from './songs-create.js';
export type { SongsCreateOps, SongsCreateState } from './songs-create.js';
