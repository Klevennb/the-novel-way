import type {
  IdeaBoard,
  IdeaCard,
  IdeaConnection,
  TrashedIdeaCard,
  TrashedIdeaConnection,
} from "./idea-board";
import { checkEntities } from "./trash-preservation";

/** Preservation rules for an idea board change, against the committed board. */
export function validateIdeaBoardTransition(
  current: IdeaBoard,
  next: IdeaBoard,
): void {
  checkEntities<IdeaCard, TrashedIdeaCard>(
    "Idea board cards",
    { id: (card) => card.id, trashed: (entry) => entry.card },
    { live: current.cards, trash: current.cardTrash },
    { live: next.cards, trash: next.cardTrash },
  );
  checkEntities<IdeaConnection, TrashedIdeaConnection>(
    "Idea board connections",
    { id: (item) => item.id, trashed: (entry) => entry.connection },
    { live: current.connections, trash: current.connectionTrash },
    { live: next.connections, trash: next.connectionTrash },
  );
}
