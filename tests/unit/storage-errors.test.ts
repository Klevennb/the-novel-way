import { expect, test } from "vitest";
import { isQuotaFailure } from "../../src/shared/primitives/storage-errors";

test("quota failures are recognized directly and through wrapped causes", () => {
  const quota = new DOMException("Storage is full", "QuotaExceededError");
  expect(isQuotaFailure(quota)).toBe(true);
  expect(isQuotaFailure({ name: "AbortError", inner: quota })).toBe(true);
  expect(isQuotaFailure(new Error("Aborted", { cause: quota }))).toBe(true);
  expect(isQuotaFailure(new Error("Other failure"))).toBe(false);
  expect(isQuotaFailure("QuotaExceededError")).toBe(false);
  expect(isQuotaFailure(null)).toBe(false);
});
