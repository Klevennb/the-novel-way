import { BrowserBookRepository } from "../src/platform/browser/book-repository";
import { storageFixture } from "./fixtures/storage";

async function runStorageExperiment() {
  const name = `novel-way-demo-${crypto.randomUUID()}`;
  let repository = new BrowserBookRepository(name);
  const failedWriter = new BrowserBookRepository(name, {
    fault: (point) => {
      if (point === "after-notes")
        throw new DOMException(
          "Demonstration quota failure",
          "QuotaExceededError",
        );
    },
  });
  try {
    const fixture = storageFixture();
    const initial = await repository.create(fixture);
    const saved = await repository.save(initial, {
      ...fixture,
      title: "Committed writing",
    });
    let failure = "";
    try {
      await failedWriter.save(saved, { ...fixture, title: "Incomplete write" });
    } catch (error) {
      failure = error instanceof Error ? error.name : String(error);
    }
    const afterFailure = await repository.read();
    const staged = await repository.stageRestore(
      { ...fixture, title: "Restored fixture" },
      saved,
    );
    repository.close();
    repository = new BrowserBookRepository(name);
    const beforeActivation = await repository.read();
    await repository.activateRestore(staged);
    const restored = await repository.read();
    const retained = await repository.readDataset(initial.datasetId);
    return {
      injectedFailure: failure,
      afterFailure: afterFailure.snapshot.title,
      reopenedBeforeActivation: beforeActivation.snapshot.title,
      activeAfterRestore: restored.snapshot.title,
      retainedOriginal: retained.snapshot.title,
    };
  } finally {
    failedWriter.close();
    await repository.destroy();
  }
}

export function mountStorageDemo(section: HTMLElement) {
  section.innerHTML =
    '<h2>03 · Transactional storage</h2><p>Create, save, inject a failed transaction, reopen, and activate a staged restore using an isolated fixture database. The database is removed afterward.</p><button>Run storage demonstration</button><pre role="status">Not run.</pre>';
  const button = section.querySelector("button");
  const output = section.querySelector("pre");
  if (!button || !output)
    throw new Error("Storage demonstration controls are missing.");
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      output.textContent = JSON.stringify(
        await runStorageExperiment(),
        null,
        2,
      );
    } catch (error) {
      output.textContent =
        error instanceof Error
          ? error.message
          : "Storage demonstration failed.";
    } finally {
      button.disabled = false;
    }
  });
}
