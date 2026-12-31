import { expect, test, vi } from "vitest";
import {
  createWritingBook,
  EditingWorkspace,
  WritingConflictError,
  releaseVanishedOwner,
  type ControlledWritingRepository,
  type BookTabs,
  type OwnerPresence,
  type SavedWritingBook,
  type WritingObservation,
} from "../../src/features/book";

/** A fenced in-memory control store, shared by every "page" of a test. */
function store() {
  let id = 0;
  const ports = {
    id: () => `id-${++id}`,
    now: () => "2026-12-30T12:00:00.000Z",
  };
  const saved: SavedWritingBook = {
    revision: 0,
    book: createWritingBook("UTC", ports),
  };
  let observation: WritingObservation = {
    raw: saved,
    control: { owner: "closed-tab", generation: 3 },
  };
  const page = (ownerId: string): ControlledWritingRepository => ({
    ownerId,
    load: async () => saved,
    create: async () => saved,
    save: async (_revision, book) => ({ revision: 1, book }),
    inspect: async () => structuredClone(observation),
    claim: async (expected) => {
      const { owner, generation } = observation.control;
      if (
        owner !== expected.control.owner ||
        generation !== expected.control.generation
      )
        throw new WritingConflictError("ownership", saved);
      observation = {
        ...observation,
        control: { owner: ownerId, generation: generation + 1 },
      };
      return structuredClone(observation);
    },
    release: async () => {
      if (observation.control.owner === ownerId)
        observation = {
          ...observation,
          control: { ...observation.control, owner: null },
        };
    },
  });
  return {
    ports,
    page,
    control: () => observation.control,
    setOwner: (owner: string | null) =>
      (observation = {
        ...observation,
        control: { owner, generation: observation.control.generation + 1 },
      }),
  };
}

/** Pages listed in `live` exist; every other recorded owner is gone. */
function presence(live: Set<string>) {
  const waits: number[] = [];
  const known: OwnerPresence = {
    isGone: async (owner, wait) => {
      waits.push(wait);
      return !live.has(owner);
    },
  };
  return { known, waits };
}

test("opening a book whose recorded owner closed claims editing control", async () => {
  const books = store();
  const pages = presence(new Set(["this-tab"]));
  const workspace = await EditingWorkspace.open(
    books.page("this-tab"),
    books.ports,
    pages.known,
  );
  expect(workspace.session.state.access).toBe("editable");
  expect(books.control()).toEqual({ owner: "this-tab", generation: 4 });
  // Opening waits a moment for a page that is still closing.
  expect(pages.waits[0]).toBeGreaterThan(0);
});

test("opening never takes control from a page that is still open", async () => {
  const books = store();
  books.setOwner("open-tab");
  const pages = presence(new Set(["open-tab", "this-tab"]));
  const workspace = await EditingWorkspace.open(
    books.page("this-tab"),
    books.ports,
    pages.known,
  );
  expect(workspace.session.state.access).toBe("read-only");
  expect(books.control().owner).toBe("open-tab");
});

test("without presence information a recorded owner is never presumed gone", async () => {
  const books = store();
  const workspace = await EditingWorkspace.open(
    books.page("this-tab"),
    books.ports,
  );
  expect(workspace.session.state.access).toBe("read-only");
  expect(books.control().owner).toBe("closed-tab");
});

test("a read-only page takes over when the editing page closes", async () => {
  const books = store();
  books.setOwner("open-tab");
  const live = new Set(["open-tab", "this-tab"]);
  const workspace = await EditingWorkspace.open(
    books.page("this-tab"),
    books.ports,
    presence(live).known,
  );
  await workspace.refresh();
  expect(workspace.session.state.access).toBe("read-only");
  live.delete("open-tab");
  await workspace.refresh();
  expect(workspace.session.state.access).toBe("editable");
  expect(books.control().owner).toBe("this-tab");
});

test("two read-only pages racing to take over end with exactly one owner", async () => {
  const books = store();
  books.setOwner("open-tab");
  const live = new Set(["open-tab", "first", "second"]);
  const first = await EditingWorkspace.open(
    books.page("first"),
    books.ports,
    presence(live).known,
  );
  const second = await EditingWorkspace.open(
    books.page("second"),
    books.ports,
    presence(live).known,
  );
  live.delete("open-tab");
  await Promise.all([first.refresh(), second.refresh()]);
  await Promise.all([first.refresh(), second.refresh()]);
  const editable = [first, second].filter(
    (workspace) => workspace.session.state.access === "editable",
  );
  expect(editable).toHaveLength(1);
  expect(books.control().owner).toBe(
    editable[0] === first ? "first" : "second",
  );
  expect(first.session.state.error).toBeUndefined();
  expect(second.session.state.error).toBeUndefined();
});

test("a page that released control on purpose does not take it back", async () => {
  const books = store();
  books.setOwner(null);
  const workspace = await EditingWorkspace.open(
    books.page("this-tab"),
    books.ports,
    presence(new Set(["this-tab"])).known,
  );
  expect(workspace.session.state.access).toBe("editable");
  await workspace.release();
  await workspace.refresh();
  await workspace.refresh();
  expect(workspace.session.state.access).toBe("read-only");
  expect(books.control().owner).toBeNull();
  await workspace.takeControl();
  expect(workspace.session.state.access).toBe("editable");
});

test("a reader leaves control another page handed back free, for Trash", async () => {
  const books = store();
  books.setOwner("open-tab");
  const workspace = await EditingWorkspace.open(
    books.page("this-tab"),
    books.ports,
    presence(new Set(["open-tab", "this-tab"])).known,
  );
  books.setOwner(null);
  await workspace.refresh();
  expect(workspace.session.state.access).toBe("read-only");
  expect(books.control().owner).toBeNull();
});

test("a gone owner counts as released only while control is unchanged", () => {
  const vanished = { owner: "closed-tab", generation: 3 };
  expect(releaseVanishedOwner(vanished, vanished)).toEqual({
    owner: null,
    generation: 3,
  });
  const reclaimed = { owner: "closed-tab", generation: 4 };
  expect(releaseVanishedOwner(reclaimed, vanished)).toEqual(reclaimed);
  const other = { owner: "open-tab", generation: 3 };
  expect(releaseVanishedOwner(other, vanished)).toEqual(other);
  expect(releaseVanishedOwner(vanished, undefined)).toEqual(vanished);
});

test("release matters only while another tab has the book: unknown counts as open", async () => {
  const books = store();
  const unknown = await EditingWorkspace.open(books.page("first"), books.ports);
  expect(unknown.otherTabsOpen).toBe(true);

  let others = false;
  const tabs: BookTabs = { othersOpen: async () => others };
  const workspace = await EditingWorkspace.open(
    books.page("second"),
    books.ports,
    presence(new Set()).known,
    tabs,
  );
  expect(workspace.otherTabsOpen).toBe(false);
  let changes = 0;
  const unwatch = workspace.watchTabs(() => ++changes);
  others = true;
  await workspace.refresh();
  await vi.waitFor(() => expect(workspace.otherTabsOpen).toBe(true));
  expect(changes).toBe(1);
  await workspace.refresh();
  expect(changes).toBe(1);
  unwatch();
});

test("a tab check that fails keeps release available and says why", async () => {
  const books = store();
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  let fail = false;
  const workspace = await EditingWorkspace.open(
    books.page("first"),
    books.ports,
    presence(new Set()).known,
    {
      othersOpen: async () => {
        if (fail) throw new DOMException("No locks", "SecurityError");
        return false;
      },
    },
  );
  expect(workspace.otherTabsOpen).toBe(false);
  fail = true;
  await workspace.refresh();
  await vi.waitFor(() => expect(workspace.otherTabsOpen).toBe(true));
  expect(logged).toHaveBeenCalledWith(
    "Could not check for other tabs of this book",
    "SecurityError",
  );
  logged.mockRestore();
});
