import {
  SharingAccess,
  SharingRounds,
  type SharingBook,
} from "../../src/features/beta-reading";
import { HttpSharingService } from "../../src/platform/browser/sharing-client";
import { MemorySharingStore } from "./memory-sharing-store";
import type { ServiceUnderTest } from "./service-harness";

/**
 * A browser: its own storage, and a network that can fail on purpose.
 * `lose` delivers the next request whose path ends with it but drops the
 * answer, as when a connection breaks after the service committed. `failAfter`
 * lets that many more requests through, then fails every one until reset.
 */
export function sharingBrowser(service: ServiceUnderTest) {
  const network = {
    lose: "",
    failAfter: Number.POSITIVE_INFINITY,
    sent: [] as string[],
  };
  const fetcher: typeof fetch = async (input, init) => {
    if (network.failAfter <= 0) throw new TypeError("Failed to fetch");
    network.failAfter--;
    const url = new URL(String(input));
    network.sent.push(`${init?.method ?? "GET"} ${url.pathname}`);
    const response = await fetch(input, init);
    if (network.lose && url.pathname.endsWith(network.lose)) {
      network.lose = "";
      throw new TypeError("Failed to fetch");
    }
    return response;
  };
  const store = new MemorySharingStore();
  const client = new HttpSharingService(service.url, fetcher);
  return {
    access: new SharingAccess(store, client),
    rounds: new SharingRounds(store, client),
    store,
    network,
  };
}
export type SharingBrowser = ReturnType<typeof sharingBrowser>;

let entries = 0;
export const sharingBook = (
  portableBookId: string,
  title = "The Harbour",
): SharingBook => ({ entryId: `entry-${++entries}`, portableBookId, title });

/** An activated browser with sharing enabled for a new book. */
export async function sharedBook(
  service: ServiceUnderTest,
  portableBookId: string = crypto.randomUUID(),
) {
  const author = sharingBrowser(service);
  const [code = ""] = service.issueCodes(1);
  const activated = await author.access.activate(code);
  if (!activated.ok) throw new Error(`Activation failed: ${activated.problem}`);
  const book = sharingBook(portableBookId);
  const enabled = await author.access.enable(book);
  if (!enabled.ok) throw new Error(`Enabling failed: ${enabled.problem}`);
  const key = author.access.keyDownload(book);
  if (!key) throw new Error("No recovery key was prepared.");
  const binding = await author.store.binding(book.entryId, portableBookId);
  if (!binding) throw new Error("No binding was stored.");
  return { author, book, key, binding };
}
