import { readActivationCode } from "./activation-code";
import {
  encodeRecoveryKey,
  readRecoveryKey,
  recoveryKeyFileName,
} from "./recovery-key";
import type { ServiceError, SharedBook } from "./sharing-contract";
import type {
  BookBinding,
  SharingService,
  SharingStore,
  StoredInstallation,
} from "./sharing-ports";

/** The book the page has open, as sharing sees it. */
export interface SharingBook {
  entryId: string;
  portableBookId: string;
  title: string;
}

export type AccessProblem =
  | ServiceError
  | "code-empty"
  | "code-malformed"
  | "not-a-key"
  | "newer-key"
  | "damaged-key"
  | "other-service"
  | "already-shared";

export type Outcome = { ok: true } | { ok: false; problem: AccessProblem };
const failed = (problem: AccessProblem): Outcome => ({ ok: false, problem });
const done: Outcome = { ok: true };

export type BookAccess =
  | { kind: "not-shared" }
  | {
      kind: "shared";
      book: SharedBook;
      source: BookBinding["source"];
      keySaved: boolean;
      /** A new key is waiting to be downloaded on this page. */
      keyReady: boolean;
    }
  /** The service no longer accepts this browser's grant; the key can restore it. */
  | { kind: "access-lost" };

export type AccessView =
  | { kind: "unavailable" }
  | { kind: "ready"; activated: boolean; book: BookAccess };

export interface KeyDownload {
  fileName: string;
  text: string;
}

/** 32 random bytes, base64url, as the contract requires for every secret. */
export function newSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

const sameService = (a: string, b: string) => {
  try {
    return new URL(a).href === new URL(b).href;
  } catch {
    return false;
  }
};

/**
 * An author's access to the sharing service from this browser. Every secret
 * is created and stored before it is sent, so an interrupted request is
 * finished by retrying or reloading rather than lost or duplicated.
 */
export class SharingAccess {
  /** Recovery keys made on this page and not yet downloaded, by binding. */
  readonly #keys = new Map<string, KeyDownload>();

  constructor(
    private readonly store: SharingStore,
    private readonly service: SharingService,
    private readonly now: () => string = () => new Date().toISOString(),
    private readonly secret: () => string = newSecret,
  ) {}

  async view(book: SharingBook): Promise<AccessView> {
    const activated = await this.#activation();
    const access = await this.#bookAccess(book);
    if (activated === "unavailable" || access === "unavailable")
      return { kind: "unavailable" };
    return { kind: "ready", activated: !!activated, book: access };
  }

  /** Redeem a code for this browser. A pending earlier attempt is finished first. */
  async activate(typed: string): Promise<Outcome> {
    const entry = readActivationCode(typed);
    if (entry.kind === "problem") return failed(`code-${entry.problem}`);
    const current = await this.#activation();
    if (current === "unavailable") return failed("unavailable");
    if (current) return done;
    const pending: StoredInstallation = {
      credential: this.secret(),
      state: "pending",
    };
    await this.store.saveInstallation(pending);
    const answer = await this.service.redeem(entry.code, pending.credential);
    if (answer.ok) {
      await this.store.saveInstallation({
        ...pending,
        state: "active",
        activatedAt: answer.value.activatedAt,
      });
      return done;
    }
    // A refused code leaves nothing to finish; an unanswered one is kept.
    if (answer.error !== "unavailable") await this.store.clearInstallation();
    return failed(answer.error);
  }

  /** Enable sharing for this book and prepare its recovery key for download. */
  async enable(book: SharingBook): Promise<Outcome> {
    const installation = await this.#activation();
    if (installation === "unavailable") return failed("unavailable");
    if (!installation) return failed("not-activated");
    const access = await this.#bookAccess(book);
    if (access === "unavailable") return failed("unavailable");
    if (access.kind === "shared") return done;
    if (access.kind === "access-lost") return failed("no-access");
    const binding: BookBinding = {
      entryId: book.entryId,
      portableBookId: book.portableBookId,
      bookId: crypto.randomUUID(),
      grant: this.secret(),
      source: "enabled",
      state: "pending",
      keySaved: false,
    };
    if (!(await this.store.claimBinding(binding)))
      return failed("already-shared");
    // Prepared before sending: if the answer is lost but the book was
    // enabled, this page can still offer the key once access is confirmed.
    const recoveryKey = this.secret();
    this.#prepareKey(book, binding.bookId, recoveryKey);
    const answer = await this.service.enable(installation.credential, {
      bookId: binding.bookId,
      portableBookId: binding.portableBookId,
      recoveryKey,
      grant: binding.grant,
    });
    if (answer.ok) {
      await this.store.saveBinding({ ...binding, state: "active" });
      return done;
    }
    if (answer.error === "unavailable") return failed("unavailable");
    this.#keys.delete(bindingKey(book));
    await this.store.releaseBinding(binding);
    if (answer.error === "not-activated") await this.store.clearInstallation();
    return failed(answer.error);
  }

  /** Give this browser control of the key's book, if it is this book. */
  async recover(book: SharingBook, keyText: string): Promise<Outcome> {
    const reading = readRecoveryKey(keyText);
    if (reading.kind === "problem") return failed(reading.problem);
    const { key } = reading;
    if (!sameService(key.service, this.service.url))
      return failed("other-service");
    if (key.portableBookId !== book.portableBookId) return failed("wrong-book");
    const existing = await this.store.binding(
      book.entryId,
      book.portableBookId,
    );
    const access = await this.#bookAccess(book);
    if (access === "unavailable") return failed("unavailable");
    if (access.kind === "shared")
      return access.book.bookId === key.bookId
        ? done
        : failed("already-shared");
    if (access.kind === "access-lost" && existing) {
      if (existing.bookId !== key.bookId) return failed("already-shared");
      await this.store.releaseBinding(existing);
    }
    const binding: BookBinding = {
      entryId: book.entryId,
      portableBookId: book.portableBookId,
      bookId: key.bookId,
      grant: this.secret(),
      source: "recovered",
      state: "pending",
      keySaved: true,
    };
    if (!(await this.store.claimBinding(binding)))
      return failed("already-shared");
    const answer = await this.service.recover(key.bookId, {
      portableBookId: book.portableBookId,
      recoveryKey: key.key,
      grant: binding.grant,
    });
    if (answer.ok) {
      await this.store.saveBinding({ ...binding, state: "active" });
      return done;
    }
    if (answer.error !== "unavailable")
      await this.store.releaseBinding(binding);
    return failed(answer.error);
  }

  /** Replace the book's recovery key; earlier key files stop working. */
  async replaceKey(book: SharingBook): Promise<Outcome> {
    const binding = await this.store.binding(book.entryId, book.portableBookId);
    if (binding?.state !== "active") return failed("no-access");
    const recoveryKey = this.secret();
    const answer = await this.service.replaceKey(
      binding.grant,
      binding.bookId,
      recoveryKey,
    );
    if (!answer.ok) return failed(answer.error);
    await this.store.saveBinding({ ...binding, keySaved: false });
    this.#prepareKey(book, binding.bookId, recoveryKey);
    return done;
  }

  /** The recovery key waiting to be downloaded for this book, if any. */
  keyDownload(book: SharingBook): KeyDownload | undefined {
    return this.#keys.get(bindingKey(book));
  }

  /** Record that the author downloaded the key; the page then forgets it. */
  async keyDownloaded(book: SharingBook): Promise<void> {
    const binding = await this.store.binding(book.entryId, book.portableBookId);
    if (binding) await this.store.saveBinding({ ...binding, keySaved: true });
    this.#keys.delete(bindingKey(book));
  }

  #prepareKey(book: SharingBook, bookId: string, key: string) {
    this.#keys.set(bindingKey(book), {
      fileName: recoveryKeyFileName(book.title),
      text: encodeRecoveryKey({
        service: this.service.url,
        bookId,
        portableBookId: book.portableBookId,
        bookTitle: book.title,
        createdAt: this.now(),
        key,
      }),
    });
  }

  /** The active installation, false when there is none, or unavailable. */
  async #activation(): Promise<StoredInstallation | false | "unavailable"> {
    const stored = await this.store.installation();
    if (!stored) return false;
    if (stored.state === "active") return stored;
    const answer = await this.service.installation(stored.credential);
    if (answer.ok) {
      const active: StoredInstallation = {
        ...stored,
        state: "active",
        activatedAt: answer.value.activatedAt,
      };
      await this.store.saveInstallation(active);
      return active;
    }
    if (answer.error !== "not-activated") return "unavailable";
    await this.store.clearInstallation();
    return false;
  }

  /** The book's access, finishing or discarding a pending binding. */
  async #bookAccess(book: SharingBook): Promise<BookAccess | "unavailable"> {
    const binding = await this.store.binding(book.entryId, book.portableBookId);
    if (!binding) return { kind: "not-shared" };
    const answer = await this.service.book(binding.grant, binding.bookId);
    if (answer.ok) {
      if (binding.state === "pending")
        await this.store.saveBinding({ ...binding, state: "active" });
      return {
        kind: "shared",
        book: answer.value,
        source: binding.source,
        keySaved: binding.keySaved,
        keyReady: this.#keys.has(bindingKey(book)),
      };
    }
    if (answer.error !== "no-access") return "unavailable";
    if (binding.state === "active") return { kind: "access-lost" };
    // The request that would have created this grant never took effect.
    await this.store.releaseBinding(binding);
    return { kind: "not-shared" };
  }
}

const bindingKey = (book: SharingBook) =>
  JSON.stringify([book.entryId, book.portableBookId]);
