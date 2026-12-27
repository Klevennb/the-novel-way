import { ACTIVATION_CODE_PATTERN } from "./sharing-contract";

export type CodeEntry =
  | { kind: "code"; code: string }
  | { kind: "problem"; problem: "empty" | "malformed" };

/**
 * Read a typed activation code the way an author might enter it: any case,
 * with or without spaces and dashes, with I or L for 1 and O for 0, as
 * Crockford base32 allows. The result is what the service hashes.
 */
export function readActivationCode(typed: string): CodeEntry {
  const code = typed
    .toUpperCase()
    .replace(/[\s-]+/g, "")
    .replace(/[IL]/g, "1")
    .replace(/O/g, "0");
  if (!code) return { kind: "problem", problem: "empty" };
  return ACTIVATION_CODE_PATTERN.test(code)
    ? { kind: "code", code }
    : { kind: "problem", problem: "malformed" };
}
