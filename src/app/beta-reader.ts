import {
  mountGeneralReader,
  mountPersonalReader,
  secretSchema,
} from "../features/beta-reading";
import {
  generalInvitationService,
  personalReadingService,
} from "../platform/browser/sharing-client";
import { BrowserGeneralReaders } from "../platform/browser/general-reader-store";
import { personalReadingStore } from "../platform/browser/personal-reading-store";
import "./beta-reader.css";

const root = document.querySelector<HTMLElement>("#reader");
if (!root) throw new Error("Missing reader mount.");

// The fragment never goes to the app host. Remove it before opening the copy.
// Following another invitation in this tab must start an independent session.
const general = location.hash.startsWith("#join=");
const secret = secretSchema.safeParse(
  location.hash.slice(general ? "#join=".length : 1),
);
history.replaceState(null, "", location.pathname);
history.scrollRestoration = "manual";
addEventListener("hashchange", () => location.reload());
const url = import.meta.env.VITE_SHARING_SERVICE_URL;
if (!secret.success) {
  root.textContent = general
    ? "This general link is invalid. Ask the author for the complete link."
    : "This personal link is missing or invalid. Open the complete link from the author to read.";
} else if (!url) {
  root.textContent =
    "Sharing is unavailable here. Ask the author for a link to the sharing site.";
} else if (general) {
  mountGeneralReader(
    root,
    generalInvitationService(url, secret.data),
    new BrowserGeneralReaders(url),
    personalReadingStore,
  );
} else {
  mountPersonalReader(
    root,
    personalReadingService(url, secret.data),
    personalReadingStore,
  );
}
