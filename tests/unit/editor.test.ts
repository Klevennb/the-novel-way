import { describe, expect, it } from "vitest";
import { openEditor } from "../../src/features/manuscript/index";

describe("editor adapter fidelity", () => {
  it("round-trips semantic blocks, Unicode, formatting, and stable identities", () => {
    const document = {
      version: 1,
      blocks: [
        {
          id: "opening",
          kind: "paragraph",
          runs: [{ text: "Hello café 🌱", marks: [] }],
        },
        {
          id: "heading",
          kind: "heading",
          level: 2,
          runs: [{ text: "Ελληνικά Привет", marks: ["bold", "italic"] }],
        },
        {
          id: "quote",
          kind: "quotation",
          runs: [{ text: "A remembered voice.", marks: ["italic"] }],
        },
        { id: "empty", kind: "paragraph", runs: [] },
        { id: "break", kind: "scene-break" },
        {
          id: "picture",
          kind: "picture",
          assetId: "asset-1",
          caption: "The harbour",
          alt: "Boats",
          decorative: false,
          width: "medium",
        },
        {
          id: "placeholder",
          kind: "picture-placeholder",
          description: "A map later",
        },
      ],
    };
    const opened = openEditor(document);
    expect(opened.kind).toBe("editable");
    if (opened.kind !== "editable") throw new Error(opened.reason);
    expect(opened.session.read().document).toEqual(document);
  });
});
