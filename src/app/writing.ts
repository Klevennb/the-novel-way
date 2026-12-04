import {
  createWritingBook,
  openWritingBook,
  WritingSession,
  mountWritingView,
} from "../features/book";
import { BrowserWritingRepository } from "../platform/browser/writing-repository";
import { downloadRecovery } from "../platform/browser/recovery-download";
import "./writing.css";

const root = document.querySelector<HTMLElement>("#app");
if (!root) throw new Error("Writing mount is missing.");
const repository = new BrowserWritingRepository();
const ports = {
  id: () => crypto.randomUUID(),
  now: () => new Date().toISOString(),
};

async function start(root: HTMLElement): Promise<void> {
  try {
    const opened = openWritingBook(await repository.load());
    if (opened.kind === "empty") {
      root.innerHTML = `<header><p>THE NOVEL WAY</p><h1>A place for your first chapter</h1></header>
        <section><p>Create a book and begin writing. Your text will be saved in this browser on this device.</p>
        <button>Create book</button><p role="alert"></p></section>`;
      const button = root.querySelector("button");
      button?.addEventListener("click", async () => {
        button.disabled = true;
        try {
          const saved = await repository.create(
            createWritingBook(
              Intl.DateTimeFormat().resolvedOptions().timeZone,
              ports,
            ),
          );
          mountWritingView(root, new WritingSession(saved, repository, ports), {
            download: downloadRecovery,
          });
        } catch {
          const error = root.querySelector('[role="alert"]');
          if (error)
            error.textContent =
              "Could not create the book. Storage may be unavailable, or a book was created in another tab. Reload to reopen existing writing, or check browser storage and try again.";
          button.disabled = false;
        }
      });
    } else if (opened.kind === "recovery") {
      root.innerHTML = `<h1>Your stored book needs recovery</h1><p>This version cannot safely edit the stored content. It has been preserved. Download a recovery copy and use a compatible version of the app.</p><button>Download recovery copy</button>`;
      root
        .querySelector("button")
        ?.addEventListener("click", () =>
          downloadRecovery(JSON.stringify(opened.raw, null, 2)),
        );
    } else {
      mountWritingView(
        root,
        new WritingSession(opened.saved, repository, ports),
        { download: downloadRecovery },
      );
    }
  } catch {
    root.innerHTML = `<h1>Could not open your book</h1><p role="alert">Browser storage is unavailable. Your stored data has not been replaced. Check browser storage permissions and reload to retry.</p><button>Retry opening</button>`;
    root.querySelector("button")?.addEventListener("click", () => {
      void start(root);
    });
  }
}
void start(root);
