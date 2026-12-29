import { newSecret } from "./sharing-access";
import type { ReaderAccess, ServiceError } from "./sharing-contract";
import type {
  GeneralInvitationService,
  GeneralReaderStore,
  PersonalReadingService,
} from "./sharing-ports";

export type Admission =
  | { kind: "offer"; roundId: string }
  | { kind: "reader"; reading: PersonalReadingService; access: ReaderAccess }
  | { kind: "failed"; error: ServiceError | "storage" };

const failed = (error: ServiceError | "storage"): Admission => ({
  kind: "failed",
  error,
});

/** A saved credential can mean admission succeeded but its answer was lost.
 * Verify it before offering a new place, even on a full or retired link. */
export class GeneralAdmission {
  constructor(
    private readonly service: GeneralInvitationService,
    private readonly identities: GeneralReaderStore,
  ) {}

  async inspect(): Promise<Admission> {
    const offer = await this.service.inspect();
    if (!offer.ok) return failed(offer.error);
    const { roundId, state } = offer.value;
    let saved: string | undefined;
    try {
      saved = await this.identities.find(roundId);
    } catch {
      return failed("storage");
    }
    if (saved) {
      const result = await this.open(roundId, saved);
      if (result.kind !== "failed" || result.error !== "no-access")
        return result;
    }
    return state === "open"
      ? { kind: "offer", roundId }
      : failed(`link-${state}`);
  }

  async join(roundId: string, displayName: string): Promise<Admission> {
    let credential: string;
    try {
      credential = await this.identities.claim(roundId, newSecret());
    } catch {
      return failed("storage");
    }
    const joined = await this.service.join(credential, displayName.trim());
    if (!joined.ok) return failed(joined.error);
    if (joined.value.roundId !== roundId) return failed("unavailable");
    return this.open(roundId, credential);
  }

  private async open(roundId: string, credential: string): Promise<Admission> {
    const reading = this.service.reading(credential);
    const result = await reading.open();
    if (!result.ok) return failed(result.error);
    if (result.value.roundId !== roundId || !result.value.pseudonym)
      return failed("unavailable");
    return { kind: "reader", reading, access: result.value };
  }
}
