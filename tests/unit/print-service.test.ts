import { describe, expect, test } from "vitest";
import {
  PrintService,
  type PrintGenerator,
  type PrintStage,
  type PrintTimers,
} from "../../src/features/print/print-service";
import type { PrintArtifact } from "../../src/features/print/artifact";
import type { PrintInput } from "../../src/features/print/print-input";
import { defaultPrintLayout } from "../../src/features/print/print-layout";
import { ContentsNotSettledError } from "../../src/features/print/print-passes";

const MADE = "2026-12-10T09:30:00.000Z";
const input = (title: string): PrintInput => ({
  manuscript: { title, chapters: [{ id: "c1", title: "One", blocks: [] }] },
  pictures: [],
  layout: defaultPrintLayout,
});
const artifact = (key: string): PrintArtifact => ({
  key,
  bytes: new Uint8Array([37, 80, 68, 70]),
  totalPages: 1,
  frontMatterPages: 0,
  chapters: [{ id: "c1", title: "One", start: 1, end: 1 }],
  passes: 1,
  elapsedMs: 1,
});

interface Run {
  key: string;
  signal: AbortSignal;
  progress(stage: PrintStage): void;
  resolve(value: PrintArtifact): void;
  reject(error: unknown): void;
}
/** A generator whose runs the test finishes by hand, keyed by book title. */
function harness() {
  const runs: Run[] = [];
  const generate: PrintGenerator = (value, options) =>
    new Promise((resolve, reject) =>
      runs.push({ key: value.manuscript.title, ...options, resolve, reject }),
    );
  const pending = new Map<number, { run: () => void; delay: number }>();
  let next = 0;
  const timers: PrintTimers = {
    set: (run, delay) => {
      pending.set(++next, { run, delay });
      return next;
    },
    clear: (handle) => pending.delete(handle as number),
  };
  const service = new PrintService(generate, timers, () => MADE);
  const fire = () => {
    const due = [...pending.values()];
    pending.clear();
    for (const timer of due) timer.run();
  };
  const ask = (key: string, revision: number, delay = 0) =>
    service.request(key, input(key), { revision }, delay);
  return { service, runs, pending, fire, ask };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("print service", () => {
  test("publishes the PDF of the latest inputs with its source", async () => {
    const { service, runs, ask } = harness();
    const seen: string[] = [];
    service.subscribe(() => seen.push(service.snapshot().activity.kind));
    ask("k1", 3);
    expect(service.snapshot().activity).toEqual({
      kind: "generating",
      progress: undefined,
    });
    runs[0]?.progress({ stage: "checking", pass: 1 });
    expect(service.snapshot().activity).toEqual({
      kind: "generating",
      progress: { stage: "checking", pass: 1 },
    });
    runs[0]?.resolve(artifact("k1"));
    await settle();
    expect(service.snapshot()).toEqual({
      activity: { kind: "idle" },
      current: {
        artifact: artifact("k1"),
        source: { revision: 3 },
        madeAt: MADE,
      },
      previous: undefined,
    });
    expect(seen).toEqual(["generating", "generating", "idle"]);
  });

  test("supersedes older work and never publishes a stale result", async () => {
    const { service, runs, ask } = harness();
    ask("k1", 1);
    ask("k2", 2);
    expect(runs[0]?.signal.aborted).toBe(true);
    // The superseded run finishes anyway: it must not appear as any PDF.
    runs[0]?.resolve(artifact("k1"));
    await settle();
    expect(service.snapshot().current).toBeUndefined();
    expect(service.snapshot().previous).toBeUndefined();
    runs[1]?.resolve(artifact("k2"));
    await settle();
    expect(service.snapshot().current?.source.revision).toBe(2);
    // A late failure from the old run changes nothing either.
    runs[0]?.reject(new Error("late"));
    await settle();
    expect(service.snapshot().activity).toEqual({ kind: "idle" });
  });

  test("offers the earlier PDF, labeled, until the current one is ready", async () => {
    const { service, runs, ask } = harness();
    ask("k1", 1);
    runs[0]?.resolve(artifact("k1"));
    await settle();
    ask("k2", 2);
    const waiting = service.snapshot();
    expect(waiting.current).toBeUndefined();
    expect(waiting.previous?.source.revision).toBe(1);
    runs[1]?.reject(new Error("Fonts failed"));
    await settle();
    expect(service.snapshot()).toMatchObject({
      activity: { kind: "failed", message: "Fonts failed" },
      current: undefined,
      previous: { source: { revision: 1 } },
    });
    // Returning to the earlier inputs makes that PDF current again.
    ask("k1", 3);
    expect(service.snapshot()).toMatchObject({
      activity: { kind: "idle" },
      current: { source: { revision: 3 } },
      previous: undefined,
    });
    expect(runs).toHaveLength(2);
  });

  test("combines rapid requests into one generation", () => {
    const { service, runs, pending, fire, ask } = harness();
    ask("k1", 1, 1000);
    ask("k2", 2, 1000);
    ask("k3", 3, 1000);
    expect(service.snapshot().activity.kind).toBe("waiting");
    expect(pending.size).toBe(1);
    expect(runs).toHaveLength(0);
    fire();
    expect(runs.map((run) => run.key)).toEqual(["k3"]);
  });

  test("repeated requests for the same inputs do not restart work", async () => {
    const { service, runs, ask } = harness();
    ask("k1", 1);
    ask("k1", 1, 1000);
    expect(runs).toHaveLength(1);
    runs[0]?.resolve(artifact("k1"));
    await settle();
    // A later revision that prints the same pages reuses the PDF.
    ask("k1", 5);
    expect(runs).toHaveLength(1);
    expect(service.snapshot().current?.source.revision).toBe(5);
  });

  test("cancels on request and retries explicitly", async () => {
    const { service, runs, pending, ask } = harness();
    ask("k1", 1, 1000);
    service.cancel();
    expect(pending.size).toBe(0);
    expect(service.snapshot().activity).toEqual({ kind: "cancelled" });
    service.retry();
    expect(runs).toHaveLength(1);
    service.cancel();
    expect(runs[0]?.signal.aborted).toBe(true);
    runs[0]?.reject(new DOMException("cancelled", "AbortError"));
    await settle();
    expect(service.snapshot().activity).toEqual({ kind: "cancelled" });
    service.cancel();
    expect(service.snapshot().activity).toEqual({ kind: "cancelled" });
    service.retry();
    runs[1]?.resolve(artifact("k1"));
    await settle();
    expect(service.snapshot().current?.artifact.key).toBe("k1");
    service.retry();
    expect(runs).toHaveLength(2);
  });

  test("rejects a result for different inputs than requested", async () => {
    const { service, runs, ask } = harness();
    ask("k1", 1);
    runs[0]?.resolve(artifact("other"));
    await settle();
    expect(service.snapshot().activity).toMatchObject({ kind: "failed" });
    expect(service.snapshot().current).toBeUndefined();
  });

  test("shows contents that never settled as an actionable failure", async () => {
    const { service, runs, ask } = harness();
    ask("k1", 1);
    runs[0]?.reject(new ContentsNotSettledError(3));
    await settle();
    expect(service.snapshot()).toMatchObject({
      activity: {
        kind: "failed",
        message: expect.stringContaining(
          "turn off “Contents” under Front matter",
        ),
      },
      current: undefined,
    });
  });

  test("explains failures without a message and unavailable books", async () => {
    const { service, runs, ask } = harness();
    ask("k1", 1);
    runs[0]?.reject("boom");
    await settle();
    expect(service.snapshot().activity).toEqual({
      kind: "failed",
      message: "The PDF could not be made.",
    });
    service.retry();
    runs[1]?.resolve(artifact("k1"));
    await settle();
    ask("k2", 2);
    service.unavailable("No chapters");
    expect(runs[2]?.signal.aborted).toBe(true);
    expect(service.snapshot()).toMatchObject({
      activity: { kind: "unavailable", message: "No chapters" },
      current: undefined,
      previous: { source: { revision: 1 } },
    });
    service.retry();
    expect(runs).toHaveLength(3);
    ask("k2", 3);
    expect(runs).toHaveLength(4);
    service.dispose();
    expect(runs[3]?.signal.aborted).toBe(true);
  });
});
