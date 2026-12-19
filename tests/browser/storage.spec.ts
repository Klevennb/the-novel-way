import { test, expect } from "./fixtures";

test("reopens a coherent revision after committing content, notes, activity, and assets", async ({
  page,
}) => {
  await page.goto("/experiments.html");
  const result = await page.evaluate(async () => {
    const name = `storage-${crypto.randomUUID()}`;
    const repository = window.experiments.createRepository(name);
    const snapshot = window.experiments.storageFixture();
    const initial = await repository.create(snapshot);
    const editor = window.experiments.openEditor(
      snapshot.document,
      snapshot.notes,
    );
    if (editor.kind !== "editable") throw new Error(editor.reason);
    editor.session.apply({
      kind: "insert",
      at: { blockId: "opening", offset: 0 },
      text: "Saved ",
    });
    const edited = editor.session.read();
    const updated = {
      ...snapshot,
      ...edited,
      title: "Saved revision",
      assets: [{ id: "harbour", bytes: new Blob(["updated picture bytes"]) }],
      activity: [
        { id: "edit-1", delta: 11, occurredAt: "2026-12-01T10:00:00Z" },
      ],
    };
    await repository.save(initial, updated);
    repository.close();
    const reopened = window.experiments.createRepository(name);
    const saved = await reopened.read();
    const media = await saved.snapshot.assets[0]?.bytes.text();
    await reopened.destroy();
    return {
      revision: saved.revision,
      title: saved.snapshot.title,
      notes: saved.snapshot.notes,
      document: saved.snapshot.document,
      activity: saved.snapshot.activity,
      media,
    };
  });
  expect(result.revision).toBe(1);
  expect(result.title).toBe("Saved revision");
  expect(result.notes).toHaveLength(3);
  expect(result.notes[0]?.anchor).toMatchObject({
    kind: "range",
    from: { blockId: "opening", offset: 12 },
    to: { blockId: "opening", offset: 17 },
  });
  expect(result.document.blocks[0]).toMatchObject({
    runs: [{ text: "Saved Hello world", marks: [] }],
  });
  expect(result.activity).toEqual([
    { id: "edit-1", delta: 11, occurredAt: "2026-12-01T10:00:00Z" },
  ]);
  expect(result.media).toBe("updated picture bytes");
});
