import type { SharedTaskCard, SharedTaskKindDescriptor } from './types.js';

/**
 * The kinds that hold a stage's own documents, for a board that declares them:
 * the close dialog links to their cards. By id, so a manifest may label them
 * and name their folders as it likes.
 */
export const STAGE_DOCUMENT_KINDS = ['changelog', 'followup', 'reflection'] as const;

export type StageDocumentKind = (typeof STAGE_DOCUMENT_KINDS)[number];

/** One declared document kind and the stage's cards of it, usually one, or none yet. */
export interface StageDocuments {
  kind: StageDocumentKind;
  cards: { path: string; title: string }[];
}

/** The document kinds a manifest declares, in the order the close dialog lists them. */
export function declaredDocumentKinds(
  kinds: readonly SharedTaskKindDescriptor[] | undefined
): StageDocumentKind[] {
  return STAGE_DOCUMENT_KINDS.filter((id) => (kinds ?? []).some((kind) => kind.id === id));
}

/** A stage's documents among its cards, one entry for each declared kind. */
export function stageDocumentsOf(
  kinds: readonly StageDocumentKind[],
  cards: readonly SharedTaskCard[]
): StageDocuments[] {
  return kinds.map((kind) => ({
    kind,
    cards: cards
      .filter((card) => card.kind === kind)
      .map((card) => ({ path: card.path, title: card.frontmatterTitle ?? card.title })),
  }));
}
