import Dexie, { type Table } from "dexie";
import {
  secretSchema,
  type GeneralReaderStore,
} from "../../features/beta-reading";

interface Identity {
  service: string;
  roundId: string;
  credential: unknown;
}

/** Reader-only credentials. Never open the author's sharing or writing databases here. */
export class BrowserGeneralReaders extends Dexie implements GeneralReaderStore {
  declare identities: Table<Identity, [string, string]>;
  private readonly service: string;

  constructor(url: string) {
    super("the-novel-way-general-readers");
    this.version(1).stores({ identities: "[service+roundId]" });
    this.service = new URL(url).href;
  }

  async find(roundId: string) {
    const saved = await this.identities.get([this.service, roundId]);
    return saved ? secretSchema.parse(saved.credential) : undefined;
  }

  claim(roundId: string, credential: string) {
    return this.transaction("rw", this.identities, async () => {
      const saved = await this.find(roundId);
      if (saved) return saved;
      await this.identities.add({
        service: this.service,
        roundId,
        credential: secretSchema.parse(credential),
      });
      return credential;
    });
  }
}
