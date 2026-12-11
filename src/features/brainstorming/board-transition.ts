import type {
  IdeaBoard,
  IdeaCard,
  IdeaConnection,
  TrashedIdeaCard,
  TrashedIdeaConnection,
} from "./idea-board";

const equal = (left: unknown, right: unknown) =>
  JSON.stringify(left) === JSON.stringify(right);

interface Entity<Value, Trashed> {
  id(value: Value): string;
  trashed(entry: Trashed): Value;
}
interface Collections<Value, Trashed> {
  live: Value[];
  trash: Trashed[];
}

/**
 * Check one kind of board entity against the committed board. Removed
 * entities must stay recoverable: nothing committed disappears, trash entries
 * are immutable, and moving between live and trash keeps the payload and the
 * list position it came from.
 */
function checkEntities<Value, Trashed extends { index: number }>(
  name: string,
  entity: Entity<Value, Trashed>,
  current: Collections<Value, Trashed>,
  next: Collections<Value, Trashed>,
): void {
  const fail = (message: string): never => {
    throw new Error(`Idea board ${name} ${message}`);
  };
  const liveNext = new Map(next.live.map((item) => [entity.id(item), item]));
  const trashNext = new Map(
    next.trash.map((item) => [entity.id(entity.trashed(item)), item]),
  );
  current.live.forEach((item, index) => {
    const id = entity.id(item);
    const trashed = trashNext.get(id);
    if (liveNext.has(id)) return;
    if (!trashed) fail("must be preserved in recoverable trash.");
    else if (!equal(entity.trashed(trashed), item) || trashed.index !== index)
      fail("trash must keep the original content and list position.");
  });
  for (const entry of current.trash) {
    const value = entity.trashed(entry);
    const id = entity.id(value);
    const restored = liveNext.get(id);
    const kept = trashNext.get(id);
    if (restored === undefined && kept === undefined)
      fail("must be preserved in recoverable trash.");
    if (kept && !equal(kept, entry)) fail("trash cannot change.");
    if (restored && !equal(restored, value))
      fail("must be restored unchanged.");
  }
  const known = new Set([
    ...current.live.map(entity.id),
    ...current.trash.map((entry) => entity.id(entity.trashed(entry))),
  ]);
  if ([...trashNext.keys()].some((id) => !known.has(id)))
    fail("cannot enter trash before it is saved.");
}

/** Preservation rules for an idea board change, against the committed board. */
export function validateIdeaBoardTransition(
  current: IdeaBoard,
  next: IdeaBoard,
): void {
  checkEntities<IdeaCard, TrashedIdeaCard>(
    "cards",
    { id: (card) => card.id, trashed: (entry) => entry.card },
    { live: current.cards, trash: current.cardTrash },
    { live: next.cards, trash: next.cardTrash },
  );
  checkEntities<IdeaConnection, TrashedIdeaConnection>(
    "connections",
    { id: (item) => item.id, trashed: (entry) => entry.connection },
    { live: current.connections, trash: current.connectionTrash },
    { live: next.connections, trash: next.connectionTrash },
  );
}
