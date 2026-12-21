import { z } from "zod";

/**
 * A citation is one source in the book's reusable collection: a website,
 * book, article or other source. Citations are book material, not
 * manuscript content, so they never contribute to word counts or activity.
 * Every field is plain text, rendered with DOM text APIs, never as HTML.
 */
export const CITATION_KINDS = ["website", "book", "article", "other"] as const;
export type CitationKind = (typeof CITATION_KINDS)[number];

export const CITATION_KIND_LABELS: Record<CitationKind, string> = {
  website: "Website",
  book: "Book",
  article: "Article",
  other: "Other source",
};

/** Bounds keep stored books predictable; ordinary sources fit easily. */
export const CITATION_TEXT_LIMIT = 2000;
export const CITATION_DETAILS_LIMIT = 10_000;
/** The longest web address browsers reliably accept. */
export const WEB_ADDRESS_LIMIT = 2048;

export interface CitationFields {
  kind: CitationKind;
  /** A descriptive title; never empty. */
  title: string;
  /** Authors, editors or other creators, as the author writes them. */
  creators: string;
  /** Website name, publisher, journal or other publication. */
  publication: string;
  /** Publication date or year, as free text. */
  published: string;
  /** Empty, or an absolute http or https address. */
  url: string;
  /** Edition, volume, pages or anything else that locates the source. */
  details: string;
}
export interface Citation extends CitationFields {
  /** Stable identity, kept through every edit. */
  id: string;
}

/**
 * Why a web address cannot be offered as a link, or undefined when it can.
 * An empty address is allowed: not every source has one.
 */
export function webAddressIssue(value: string): string | undefined {
  if (!value) return undefined;
  if (value.length > WEB_ADDRESS_LIMIT)
    return `Shorten the web address to ${WEB_ADDRESS_LIMIT} characters or fewer.`;
  if (/\s/.test(value))
    return "Remove the spaces from the web address, or leave it empty.";
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return "Enter the full web address, starting with https:// or http://, or leave it empty.";
  }
  if (url.protocol !== "https:" && url.protocol !== "http:")
    return "Only web addresses starting with https:// or http:// can be linked. Change the address or leave it empty.";
  if (!url.hostname)
    return "Add the website's name to the web address, for example https://example.com.";
  return undefined;
}

/** True when `url` can be offered as an external link. */
export function isLinkable(url: string): boolean {
  return !!url && webAddressIssue(url) === undefined;
}

const text = (limit: number, field: string) =>
  z
    .string()
    .max(limit, `Shorten the ${field} to ${limit} characters or fewer.`);

/** Saved fields are already trimmed; the commands trim author input. */
export const citationFieldsSchema = z.strictObject({
  kind: z.enum(CITATION_KINDS),
  title: text(CITATION_TEXT_LIMIT, "title").refine(
    (value) => value.trim().length > 0,
    "Enter a title for the citation.",
  ),
  creators: text(CITATION_TEXT_LIMIT, "authors or creators"),
  publication: text(CITATION_TEXT_LIMIT, "publisher or publication"),
  published: text(CITATION_TEXT_LIMIT, "publication date"),
  url: z.string().superRefine((value, context) => {
    const issue = webAddressIssue(value);
    if (issue) context.addIssue({ code: "custom", message: issue });
  }),
  details: text(CITATION_DETAILS_LIMIT, "other details"),
});

/** The identity comes first, as commands create it, so key order is stable. */
export const citationSchema = z.strictObject({
  id: z.string().min(1),
  ...citationFieldsSchema.shape,
});

/** Problems with a stored collection that field schemas cannot see. */
export function citationIssues(citations: readonly Citation[]): string[] {
  const ids = new Set(citations.map((citation) => citation.id));
  const issues: string[] = [];
  if (ids.size !== citations.length)
    issues.push("Duplicate citation identity.");
  if (
    citations.some((citation) =>
      TEXT_FIELDS.some((field) => citation[field] !== citation[field].trim()),
    )
  )
    issues.push("Citation text is not trimmed.");
  return issues;
}

export const TEXT_FIELDS = [
  "title",
  "creators",
  "publication",
  "published",
  "url",
  "details",
] as const satisfies readonly (keyof CitationFields)[];
