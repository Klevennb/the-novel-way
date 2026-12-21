import {
  TEXT_FIELDS,
  citationFieldsSchema,
  type Citation,
  type CitationFields,
} from "./citation";

export type CitationCommand =
  | { kind: "add"; fields: CitationFields }
  | { kind: "edit"; id: string; fields: CitationFields }
  | { kind: "remove"; id: string }
  /** Undo a removal: the same citation, with its identity, at its index. */
  | { kind: "restore"; citation: Citation; index: number };

export interface CitationChange {
  citations: Citation[];
  changed: boolean;
  createdId?: string;
  /** What a removal took out, so the author can undo it. */
  removed?: { citation: Citation; index: number };
}

/** A refused citation command; the message is safe to show the author. */
export class CitationCommandError extends Error {
  /** The form field the author should correct, when there is one. */
  readonly field?: keyof CitationFields;
  constructor(message: string, field?: keyof CitationFields) {
    super(message);
    this.name = "CitationCommandError";
    this.field = field;
  }
}

/** Trim author input and validate it; refused input throws with a message. */
export function normalizeCitationFields(raw: CitationFields): CitationFields {
  const trimmed: CitationFields = {
    kind: raw.kind,
    title: "",
    creators: "",
    publication: "",
    published: "",
    url: "",
    details: "",
  };
  for (const field of TEXT_FIELDS) trimmed[field] = raw[field].trim();
  const parsed = citationFieldsSchema.safeParse(trimmed);
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0];
  throw new CitationCommandError(
    issue?.message ?? "Check the citation details.",
    fieldName(issue?.path[0]),
  );
}

function fieldName(value: unknown): keyof CitationFields | undefined {
  if (value === "kind") return "kind";
  return TEXT_FIELDS.find((field) => field === value);
}

const sameFields = (citation: Citation, fields: CitationFields) =>
  (Object.keys(fields) as (keyof CitationFields)[]).every(
    (key) => citation[key] === fields[key],
  );

/**
 * Apply one command to the collection, returning a new array. Identities
 * never change: edits keep the citation's ID and position, and a restore
 * returns the removed citation unchanged.
 */
export function applyCitationCommand(
  citations: readonly Citation[],
  command: CitationCommand,
  ports: { id(): string },
): CitationChange {
  const find = (id: string) => {
    const index = citations.findIndex((citation) => citation.id === id);
    if (index < 0)
      throw new CitationCommandError(
        "This citation is no longer in the collection. Your entered details are retained.",
      );
    return index;
  };
  switch (command.kind) {
    case "add": {
      const createdId = ports.id();
      if (citations.some((citation) => citation.id === createdId))
        throw new CitationCommandError(
          "The citation could not be added safely. Try again.",
        );
      const citation = {
        id: createdId,
        ...normalizeCitationFields(command.fields),
      };
      return { citations: [...citations, citation], changed: true, createdId };
    }
    case "edit": {
      const index = find(command.id);
      const fields = normalizeCitationFields(command.fields);
      const existing = citations[index];
      if (!existing || sameFields(existing, fields))
        return { citations: [...citations], changed: false };
      const next = [...citations];
      next[index] = { id: existing.id, ...fields };
      return { citations: next, changed: true };
    }
    case "remove": {
      const index = find(command.id);
      const citation = citations[index];
      if (!citation) return { citations: [...citations], changed: false };
      return {
        citations: citations.filter((_, position) => position !== index),
        changed: true,
        removed: { citation, index },
      };
    }
    case "restore": {
      if (citations.some((item) => item.id === command.citation.id))
        throw new CitationCommandError(
          "This citation is already in the collection.",
        );
      const restored = {
        id: command.citation.id,
        ...normalizeCitationFields(command.citation),
      };
      const index = Math.min(Math.max(command.index, 0), citations.length);
      const next = [...citations];
      next.splice(index, 0, restored);
      return { citations: next, changed: true };
    }
  }
}
