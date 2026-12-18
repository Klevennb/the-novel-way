import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";

test.use({
  launchOptions: {
    firefoxUserPrefs: {
      "dom.storageManager.prompt.testing": true,
      "dom.storageManager.prompt.testing.allow": true,
    },
  },
});

for (const permission of [
  "unsupported",
  "denied",
  "granted",
  "failed",
] as const) {
  test(`storage persistence ${permission} keeps writing and backup available`, async ({
    page,
  }) => {
    await page.addInitScript((permission) => {
      Object.defineProperty(navigator.storage, "persisted", {
        value: permission === "unsupported" ? undefined : async () => false,
      });
      Object.defineProperty(navigator.storage, "persist", {
        value:
          permission === "unsupported"
            ? undefined
            : async () => {
                if (permission === "failed")
                  throw new DOMException(
                    "Permission unavailable",
                    "NotAllowedError",
                  );
                return permission === "granted";
              },
      });
    }, permission);
    await openBook(page);
    await page
      .getByRole("button", { name: "Create book", exact: true })
      .click();
    const editor = page.getByRole("textbox", {
      name: "Chapter text",
      exact: true,
    });
    await editor.fill("Writing stays safe when persistence is unavailable.");
    await expect(page.getByRole("status")).toHaveText("Saved");
    const request = page.getByRole("button", {
      name: "Request persistent storage",
      exact: true,
    });
    if (permission === "unsupported") {
      await expect(request).toBeHidden();
      await expect(page.locator("#storage-durability")).toContainText(
        "does not support",
      );
    } else {
      await request.click();
      await expect(page.locator("#storage-durability")).toContainText(
        permission === "granted"
          ? "Persistent storage is granted"
          : permission === "denied"
            ? "Storage is best effort"
            : "request failed",
      );
    }
    await expect(page.locator("#storage")).toContainText(
      "Persistence is not a backup",
    );
    await expect(editor).toHaveText(
      "Writing stays safe when persistence is unavailable.",
    );
    const downloaded = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Download full backup", exact: true })
      .click();
    expect((await downloaded).suggestedFilename()).toContain(".novelway");
  });
}

test("native browser persistence status and request agree with the platform", async ({
  page,
  context,
  browserName,
}) => {
  // Firefox normally asks a browser-chrome permission question. Grant the
  // real permission so this native API check does not wait on that prompt.
  if (browserName === "firefox")
    await context.grantPermissions(["persistent-storage"], {
      origin: "http://127.0.0.1:4173",
    });
  await openBook(page);
  const result = await page.evaluate(async () => {
    const modulePath = "/src/platform/browser/storage-durability.ts";
    const {
      BrowserStorageDurability,
    }: typeof import("../../src/platform/browser/storage-durability") =
      await import(modulePath);
    const durability = new BrowserStorageDurability(navigator.storage);
    const requested = await durability.request();
    return {
      requested,
      current: await durability.status(),
      native: await navigator.storage.persisted(),
    };
  });
  expect(result.current).toBe(result.native ? "persistent" : "best-effort");
  expect(["persistent", "best-effort"]).toContain(result.requested);
});
