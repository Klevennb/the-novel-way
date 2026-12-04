import { expect, test } from "vitest";
import {
  createWritingBook,
  WritingSession,
  WritingConflictError,
  chapterText,
  EditingWorkspace,
  type SavedWritingBook,
  type WritingRepository,
  type ControlledWritingRepository,
  type WritingObservation,
} from "../../src/features/book";

function fixture() {
  let id = 0;
  const ports = {
    id: () => `id-${++id}`,
    now: () => "2026-12-03T12:00:00.000Z",
  };
  const saved: SavedWritingBook = {
    revision: 0,
    book: createWritingBook("UTC", ports),
  };
  const repository: WritingRepository = {
    load: async () => saved,
    create: async () => saved,
    save: async (_revision, book) => ({ revision: 1, book }),
  };
  return { ports, saved, repository };
}

test("secondary sessions refresh committed content but never replace a losing draft", () => {
  const { ports, saved, repository } = fixture();
  const reader = new WritingSession(saved, repository, ports, false);
  reader.edit("Must not edit");
  expect(chapterText(reader.state.book)).toBe("");
  const writer = new WritingSession(saved, repository, ports);
  writer.edit("Committed remotely");
  const remote = { revision: 1, book: writer.state.book };
  reader.observe(remote, false);
  expect(chapterText(reader.state.book)).toBe("Committed remotely");
  const loser = new WritingSession(saved, repository, ports);
  loser.edit("Losing draft");
  loser.observe(remote, false);
  expect(loser.state).toMatchObject({
    access: "read-only",
    status: "failed",
    conflict: remote,
  });
  expect(chapterText(loser.state.book)).toBe("Losing draft");
  expect(loser.recoveryDownload()).toContain("Losing draft");
});

test.each(["ownership", "revision"] as const)(
  "an authoritative %s conflict exposes the committed book without discarding the draft",
  async (reason) => {
    const { ports, saved, repository } = fixture();
    const remote = { ...saved, revision: 1 };
    const session = new WritingSession(
      saved,
      {
        ...repository,
        save: async () => {
          throw new WritingConflictError(reason, remote);
        },
      },
      ports,
    );
    session.edit("Keep this draft");
    await session.flush();
    expect(session.state).toMatchObject({
      access: "read-only",
      status: "failed",
      conflict: remote,
    });
    expect(chapterText(session.state.book)).toBe("Keep this draft");
    await session.flush();
    expect(session.state.conflict).toEqual(remote);
  },
);

test("unsupported remote content pauses writing without replacing the local draft", () => {
  const { ports, saved, repository } = fixture();
  const session = new WritingSession(saved, repository, ports);
  session.edit("Retain this local draft");
  session.observe(
    { ...saved, book: { ...saved.book, reportingTimeZone: "invalid" } },
    false,
  );
  expect(session.state).toMatchObject({
    access: "read-only",
    status: "failed",
    error: expect.stringContaining("recovery"),
  });
  expect(session.recoveryDownload()).toContain("Retain this local draft");
});

test("workspace claims unowned books, refreshes readers, and refuses to take over a retained draft", async () => {
  const { ports, saved, repository } = fixture();
  let observation: WritingObservation = {
    raw: saved,
    control: { owner: null, generation: 0 },
  };
  const controlled: ControlledWritingRepository = {
    ...repository,
    ownerId: "this-tab",
    inspect: async () => structuredClone(observation),
    claim: async () =>
      (observation = {
        ...observation,
        control: {
          owner: "this-tab",
          generation: observation.control.generation + 1,
        },
      }),
    release: async () => {
      observation = {
        ...observation,
        control: { ...observation.control, owner: null },
      };
    },
  };
  const workspace = await EditingWorkspace.open(controlled, ports);
  expect(workspace.session.state.access).toBe("editable");
  await workspace.release();
  expect(workspace.session.state.access).toBe("read-only");
  await workspace.takeControl();
  workspace.session.edit("Preserve on takeover");
  observation = { raw: saved, control: { owner: "other-tab", generation: 4 } };
  await workspace.refresh();
  await workspace.takeControl();
  expect(workspace.session.state.access).toBe("read-only");
  expect(workspace.session.recoveryDownload()).toContain(
    "Preserve on takeover",
  );
});

test("a successful authoritative control check re-enables retry after a temporary check failure", () => {
  const { ports, saved, repository } = fixture();
  const session = new WritingSession(saved, repository, ports);
  session.edit("Retained work");
  session.pause("Control check failed");
  session.observe(saved, true);
  expect(session.state.access).toBe("editable");
  expect(chapterText(session.state.book)).toBe("Retained work");
});

test("ownership loss during an in-flight save cannot clear the conflict or erase its draft", async () => {
  const { ports, saved, repository } = fixture();
  let finish: (value: SavedWritingBook) => void = () => {};
  const pending = new Promise<SavedWritingBook>((resolve) => {
    finish = resolve;
  });
  const session = new WritingSession(
    saved,
    { ...repository, save: () => pending },
    ports,
  );
  session.edit("In-flight losing prose");
  const saving = session.flush();
  session.observe(saved, false);
  expect(session.useCommittedAfterRecovery()).toBe(false);
  finish({ revision: 1, book: session.state.book });
  await saving;
  expect(session.state.status).toBe("failed");
  expect(session.state.conflict).toEqual(saved);
  expect(session.useCommittedAfterRecovery()).toBe(true);
  expect(chapterText(session.state.book)).toBe("");
  expect(session.recoveryDownload()).toContain("In-flight losing prose");
  expect(session.useCommittedAfterRecovery()).toBe(false);
});

test("storage and unsupported-content failures preserve recovery access through the workspace", async () => {
  const { ports, saved, repository } = fixture();
  let observation: WritingObservation = {
    raw: saved,
    control: { owner: null, generation: 0 },
  };
  let failClaim = true;
  let failRead = false;
  let failRelease = true;
  const controlled: ControlledWritingRepository = {
    ...repository,
    ownerId: "this-tab",
    inspect: async () => {
      if (failRead) throw new Error("Unavailable");
      return structuredClone(observation);
    },
    claim: async () => {
      if (failClaim) throw new Error("Storage unavailable");
      return (observation = {
        ...observation,
        control: {
          owner: "this-tab",
          generation: observation.control.generation + 1,
        },
      });
    },
    release: async () => {
      if (failRelease) throw new Error("Unavailable");
      observation = {
        ...observation,
        control: { ...observation.control, owner: null },
      };
    },
  };
  const workspace = await EditingWorkspace.open(controlled, ports);
  expect(workspace.session.state).toMatchObject({
    access: "read-only",
    error: expect.stringContaining("storage"),
  });
  await workspace.takeControl();
  expect(workspace.session.state.error).toContain("storage");
  await workspace.release();
  expect(workspace.session.state.error).toContain("release");
  failClaim = false;
  await workspace.takeControl();
  expect(workspace.session.state.access).toBe("editable");
  const future = { ...saved, book: { ...saved.book, schemaVersion: 99 } };
  observation = { ...observation, raw: future };
  await workspace.refresh();
  await workspace.takeControl();
  expect(JSON.parse(workspace.savedRecoveryDownload())).toEqual(future);
  expect(workspace.session.state.error).toContain("recovery");
  observation = { ...observation, raw: saved };
  await workspace.refresh();
  workspace.session.edit("Retained during check failure");
  failRead = true;
  await workspace.refresh();
  await workspace.release();
  expect(workspace.session.recoveryDownload()).toContain(
    "Retained during check failure",
  );
  expect(workspace.session.state.error).toContain("check editing control");
  failRead = false;
  failRelease = false;
  await workspace.refresh();
  expect(workspace.session.state.access).toBe("editable");
});
