import { describe, expect, test } from "vitest";
import {
  CITATION_TEXT_LIMIT,
  CitationCommandError,
  WEB_ADDRESS_LIMIT,
  applyCitationCommand,
  citationIssues,
  citationSchema,
  isLinkable,
  normalizeCitationFields,
  webAddressIssue,
  type Citation,
  type CitationFields,
} from "../../src/features/citations/content";

const fields = (overrides: Partial<CitationFields> = {}): CitationFields => ({
  kind: "book",
  title: "The Lighthouse Keeper's Manual",
  creators: "A. Keeper",
  publication: "Harbour Press",
  published: "1911",
  url: "",
  details: "2nd edition, pp. 4–9",
  ...overrides,
});
function ids() {
  let next = 0;
  return { id: () => `citation-${++next}` };
}
function refused(action: () => unknown): CitationCommandError {
  try {
    action();
  } catch (error) {
    if (error instanceof CitationCommandError) return error;
    throw error;
  }
  throw new Error("Expected the command to be refused");
}

describe("web addresses", () => {
  test("accepts empty, http and https addresses", () => {
    expect(webAddressIssue("")).toBeUndefined();
    expect(webAddressIssue("https://example.com/a?b=c#d")).toBeUndefined();
    expect(webAddressIssue("http://example.org")).toBeUndefined();
    expect(isLinkable("https://example.com")).toBe(true);
    expect(isLinkable("")).toBe(false);
  });

  test("refuses addresses that cannot be offered as safe links", () => {
    expect(webAddressIssue("example.com")).toMatch(/full web address/);
    expect(webAddressIssue("javascript:alert(1)")).toMatch(/https:\/\//);
    expect(webAddressIssue("data:text/html,hi")).toMatch(/https:\/\//);
    expect(webAddressIssue("file:///C:/secret.txt")).toMatch(/https:\/\//);
    expect(webAddressIssue("https://exa mple.com")).toMatch(/spaces/);
    expect(
      webAddressIssue("https://example.com/" + "a".repeat(WEB_ADDRESS_LIMIT)),
    ).toMatch(/Shorten/);
    expect(isLinkable("javascript:alert(1)")).toBe(false);
  });
});

describe("citation commands", () => {
  test("adding trims input, assigns a stable identity and keeps order", () => {
    const port = ids();
    const first = applyCitationCommand(
      [],
      {
        kind: "add",
        fields: fields({ title: "  First  ", url: " https://a.example " }),
      },
      port,
    );
    expect(first).toMatchObject({ changed: true, createdId: "citation-1" });
    expect(first.citations[0]).toMatchObject({
      id: "citation-1",
      title: "First",
      url: "https://a.example",
    });
    const second = applyCitationCommand(
      first.citations,
      { kind: "add", fields: fields({ kind: "website", title: "Second" }) },
      port,
    );
    expect(second.citations.map((item) => item.title)).toEqual([
      "First",
      "Second",
    ]);
    expect(citationIssues(second.citations)).toEqual([]);
  });

  test("editing keeps the identity and position; unchanged edits are no-ops", () => {
    const port = ids();
    let citations: Citation[] = [];
    for (const title of ["A", "B", "C"])
      citations = applyCitationCommand(
        citations,
        { kind: "add", fields: fields({ title }) },
        port,
      ).citations;
    const edited = applyCitationCommand(
      citations,
      {
        kind: "edit",
        id: "citation-2",
        fields: fields({ kind: "article", title: "B revised" }),
      },
      port,
    );
    expect(edited.changed).toBe(true);
    expect(edited.citations.map((item) => [item.id, item.title])).toEqual([
      ["citation-1", "A"],
      ["citation-2", "B revised"],
      ["citation-3", "C"],
    ]);
    expect(citations[1]?.title).toBe("B");
    const same = applyCitationCommand(
      edited.citations,
      {
        kind: "edit",
        id: "citation-2",
        fields: fields({ kind: "article", title: " B revised " }),
      },
      port,
    );
    expect(same.changed).toBe(false);
  });

  test("removal reports what to undo and restore returns it at its index", () => {
    const port = ids();
    let citations: Citation[] = [];
    for (const title of ["A", "B", "C"])
      citations = applyCitationCommand(
        citations,
        { kind: "add", fields: fields({ title }) },
        port,
      ).citations;
    const removed = applyCitationCommand(
      citations,
      { kind: "remove", id: "citation-2" },
      port,
    );
    expect(removed.citations.map((item) => item.title)).toEqual(["A", "C"]);
    expect(removed.removed).toEqual({ citation: citations[1], index: 1 });
    const restored = applyCitationCommand(
      removed.citations,
      { kind: "restore", citation: must(citations[1]), index: 1 },
      port,
    );
    expect(restored.citations).toEqual(citations);
    // An index beyond the current list is clamped, never dropped.
    const clamped = applyCitationCommand(
      [],
      { kind: "restore", citation: must(citations[2]), index: 7 },
      port,
    );
    expect(clamped.citations).toEqual([citations[2]]);
    expect(
      refused(() =>
        applyCitationCommand(
          citations,
          { kind: "restore", citation: must(citations[0]), index: 0 },
          port,
        ),
      ).message,
    ).toMatch(/already/);
  });

  test("refused input names the field and leaves the collection unchanged", () => {
    const port = ids();
    const citations = applyCitationCommand(
      [],
      { kind: "add", fields: fields() },
      port,
    ).citations;
    const frozen = JSON.stringify(citations);
    const blank = refused(() =>
      applyCitationCommand(
        citations,
        { kind: "add", fields: fields({ title: "   " }) },
        port,
      ),
    );
    expect(blank).toMatchObject({ field: "title" });
    expect(blank.message).toMatch(/Enter a title/);
    const badUrl = refused(() =>
      applyCitationCommand(
        citations,
        {
          kind: "edit",
          id: "citation-1",
          fields: fields({ url: "www.x.com" }),
        },
        port,
      ),
    );
    expect(badUrl).toMatchObject({ field: "url" });
    const long = refused(() =>
      normalizeCitationFields(
        fields({ creators: "x".repeat(CITATION_TEXT_LIMIT + 1) }),
      ),
    );
    expect(long).toMatchObject({ field: "creators" });
    expect(
      refused(() =>
        applyCitationCommand(citations, { kind: "remove", id: "gone" }, port),
      ).message,
    ).toMatch(/no longer in the collection/);
    expect(JSON.stringify(citations)).toBe(frozen);
  });

  test("an identity collision refuses the addition", () => {
    const port = { id: () => "same" };
    const citations = applyCitationCommand(
      [],
      { kind: "add", fields: fields() },
      port,
    ).citations;
    expect(() =>
      applyCitationCommand(citations, { kind: "add", fields: fields() }, port),
    ).toThrow(CitationCommandError);
  });
});

describe("stored citations", () => {
  test("the schema refuses unknown fields, kinds and unsafe addresses", () => {
    const valid = { id: "c", ...fields() };
    expect(citationSchema.safeParse(valid).success).toBe(true);
    for (const raw of [
      { ...valid, extra: true },
      { ...valid, kind: "podcast" },
      { ...valid, url: "javascript:alert(1)" },
      { ...valid, title: "" },
      { ...valid, id: "" },
    ])
      expect(citationSchema.safeParse(raw).success).toBe(false);
  });

  test("collection issues find duplicate identities and untrimmed text", () => {
    const one = { id: "c", ...fields() };
    expect(citationIssues([one, { ...one }])).toContain(
      "Duplicate citation identity.",
    );
    expect(citationIssues([{ ...one, details: "pages " }])).toContain(
      "Citation text is not trimmed.",
    );
  });
});

function must<T>(value: T | undefined): T {
  if (value === undefined) throw new Error("Fixture value missing");
  return value;
}
