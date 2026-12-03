import Dexie, { type EntityTable } from "dexie";
import type { BookSnapshot, Head } from "../../features/book";

export interface Dataset {
  id: string;
  bookId: string;
  title: string;
  revision: number;
  status: "active" | "staged" | "retained";
  basedOn?: Head;
}
export class BookDatabase extends Dexie {
  declare heads: EntityTable<{ id: string; datasetId: string }, "id">;
  declare datasets: EntityTable<Dataset, "id">;
  declare documents: EntityTable<
    { id: string; content: BookSnapshot["document"] },
    "id"
  >;
  declare notes: EntityTable<
    { id: string; items: BookSnapshot["notes"] },
    "id"
  >;
  declare activity: EntityTable<
    { id: string; items: BookSnapshot["activity"] },
    "id"
  >;
  declare assets: EntityTable<
    { id: string; items: BookSnapshot["assets"] },
    "id"
  >;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      heads: "id",
      datasets: "id,status",
      documents: "id",
      notes: "id",
      activity: "id",
      assets: "id",
    });
  }
}
