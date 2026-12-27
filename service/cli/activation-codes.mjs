import { createHash, randomBytes } from "node:crypto";

/** Crockford base32: no I, L, O or U, so a code survives being read aloud. */
export const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const CODE_LENGTH = 20;
export const MAX_CODES = 50;
const LABEL = /^[A-Za-z0-9 _.,-]{0,60}$/;

/** A new code of 100 random bits. 256 is a multiple of 32, so each character is uniform. */
export function newCode(random = randomBytes) {
  return [...random(CODE_LENGTH)]
    .map((byte) => ALPHABET[byte % ALPHABET.length])
    .join("");
}

/** The code as an operator hands it out: four groups of five. */
export const displayCode = (code) => code.match(/.{5}/g).join("-");

/** Hex SHA-256 of the code, exactly as the service hashes what it receives. */
export const codeHash = (code) =>
  createHash("sha256").update(code, "utf8").digest("hex");

/**
 * One INSERT for every code. `wrangler d1 execute` takes no bound parameters,
 * so every value is checked to contain only characters that cannot end a
 * SQL string: hex hashes, an ISO time and a restricted label.
 */
export function insertSql(codes, label, issuedAt) {
  if (!LABEL.test(label))
    throw new Error(
      "A label may hold up to 60 letters, digits, spaces and _ . , - only.",
    );
  if (!/^[0-9TZ:.-]+$/.test(issuedAt)) throw new Error("Invalid issue time.");
  const rows = codes.map((code) => {
    const hash = codeHash(code);
    if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error("Invalid code hash.");
    return `('${hash}', '${label}', '${issuedAt}')`;
  });
  return `INSERT INTO activation_codes (code_hash, label, issued_at) VALUES ${rows.join(", ")};`;
}

/** Parse the command line: a target, and optionally a count, label and local state folder. */
export function parseArguments(argv) {
  const options = {
    count: 1,
    label: "",
    target: undefined,
    persistTo: undefined,
  };
  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index];
    const value = () => {
      const next = argv[++index];
      if (next === undefined) throw new Error(`${argument} needs a value.`);
      return next;
    };
    if (argument === "--local" || argument === "--remote")
      options.target = argument.slice(2);
    else if (argument === "--count") options.count = Number(value());
    else if (argument === "--label") options.label = value();
    else if (argument === "--persist-to") options.persistTo = value();
    else throw new Error(`Unknown option: ${argument}`);
  }
  if (!options.target)
    throw new Error("Choose where to issue codes: --local or --remote.");
  if (
    !Number.isInteger(options.count) ||
    options.count < 1 ||
    options.count > MAX_CODES
  )
    throw new Error(`--count must be a whole number from 1 to ${MAX_CODES}.`);
  if (options.persistTo && options.target !== "local")
    throw new Error("--persist-to applies only with --local.");
  return options;
}
