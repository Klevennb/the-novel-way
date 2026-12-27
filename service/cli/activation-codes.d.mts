export const ALPHABET: string;
export const CODE_LENGTH: number;
export const MAX_CODES: number;
export function newCode(random?: (size: number) => Uint8Array): string;
export function displayCode(code: string): string;
export function codeHash(code: string): string;
export function insertSql(
  codes: string[],
  label: string,
  issuedAt: string,
): string;
export function parseArguments(argv: string[]): {
  count: number;
  label: string;
  target: "local" | "remote";
  persistTo: string | undefined;
};
