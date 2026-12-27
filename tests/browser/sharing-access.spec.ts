import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import type { Locator, Page } from "@playwright/test";
import { strFromU8, unzipSync } from "fflate";
import type { SavedWritingBook } from "../../src/features/book";
import { RELEASE_WIDTHS, overflow, smallTargets } from "./accessibility-audit";
import { test, expect } from "./fixtures";
import { bookWith, chapter, paragraph, seedBook } from "./reader-fixtures";
import { replacement, transfer } from "./transfer-helpers";

/** The app built with a sharing service, and that local service. */
const APP = "http://127.0.0.1:4174";
const SERVICE = "http://127.0.0.1:8788";
test.use({ baseURL: APP });

const book = () =>
  bookWith([chapter("c1", "Harbour", [paragraph("c1-p", "Boats rocked.")])]);
const otherBook = () =>
  bookWith(
    [chapter("o1", "Elsewhere", [paragraph("o1-p", "A different book.")])],
    (draft) => {
      draft.id = "an-unrelated-book";
      draft.title = "Another Book";
    },
  );

/** Issue codes with the operator's command, against the local service. */
function issueCode(): string {
  const output = execFileSync(
    process.execPath,
    [
      "service/cli/issue-codes.mjs",
      "--local",
      "--persist-to",
      ".wrangler/sharing-e2e",
      "--label",
      "browser journey",
    ],
    { encoding: "utf8" },
  );
  const [code] = output.match(/^[0-9A-Z]{5}(?:-[0-9A-Z]{5}){3}$/m) ?? [];
  if (!code) throw new Error(`No code was issued: ${output}`);
  return code;
}

/** Requests from the page to the sharing service. */
function watchService(page: Page) {
  const sent: string[] = [];
  page.on("request", (request) => {
    if (request.url().startsWith(SERVICE))
      sent.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  return sent;
}

async function openSharing(page: Page, saved: SavedWritingBook) {
  await seedBook(page, saved, [], undefined, APP);
  await page.goto("/");
  const href = await page.locator("#shelf a").last().getAttribute("href");
  const entry = new URL(href ?? "", APP).searchParams.get("entry");
  await page.goto(`/beta-reading.html?entry=${entry}`);
  const panel = page.getByRole("region", { name: "Sharing with readers" });
  await expect(panel.locator("#sharing-checking")).toBeHidden();
  return { panel, entry };
}

const status = (panel: Locator) => panel.getByRole("status");
const acknowledge = (panel: Locator) =>
  panel
    .getByLabel(
      "I understand that the service's administrators could read what I share.",
    )
    .check();

async function activateAndEnable(panel: Locator) {
  await acknowledge(panel);
  await panel.getByLabel("Activation code").fill(issueCode());
  await panel.getByRole("button", { name: "Activate sharing" }).click();
  await expect(status(panel)).toHaveText(
    "This browser is activated for sharing.",
  );
  const enable = panel.getByRole("button", {
    name: "Enable sharing for this book",
  });
  await expect(enable).toBeFocused();
  await enable.click();
  await expect(status(panel)).toHaveText(/Sharing is enabled for this book/);
}

async function downloadKey(page: Page, panel: Locator) {
  const downloading = page.waitForEvent("download");
  await panel.getByRole("button", { name: "Download recovery key" }).click();
  const download = await downloading;
  const path = await download.path();
  if (!path) throw new Error("The recovery key was not downloaded.");
  return {
    name: download.suggestedFilename(),
    mimeType: "application/json",
    buffer: await readFile(path),
  };
}

test("an author activates, enables a book and recovers it in another browser", async ({
  page,
  browser,
}) => {
  const { panel } = await openSharing(page, book());
  await expect(panel).toContainText(
    "the service's administrators could technically read it",
  );
  await panel.getByLabel("Activation code").fill(issueCode());
  await panel.getByRole("button", { name: "Activate sharing" }).click();
  await expect(status(panel)).toHaveText(/Confirm that you understand/);
  await activateAndEnable(panel);
  await expect(panel).toContainText("It has no beta reading rounds yet.");
  const key = await downloadKey(page, panel);
  expect(key.name).toBe("The Tidewater recovery key.novelway-key");
  await expect(status(panel)).toHaveText(/Recovery key downloaded/);
  await expect(
    panel.getByRole("button", { name: "Replace recovery key" }),
  ).toBeFocused();

  // A fresh browser with an imported copy has no rights until the key is used.
  const laptop = await browser.newContext({ baseURL: APP });
  const other = await laptop.newPage();
  const sent = watchService(other);
  const recovered = await openSharing(other, book());
  expect(sent).toEqual([]);
  await expect(
    recovered.panel.getByRole("button", { name: "Activate sharing" }),
  ).toBeVisible();
  await acknowledge(recovered.panel);
  await recovered.panel.getByLabel("Book recovery key file").setInputFiles(key);
  await recovered.panel
    .getByRole("button", { name: "Recover this book" })
    .click();
  await expect(status(recovered.panel)).toHaveText(
    "You now control this book's rounds in this browser.",
  );
  await expect(recovered.panel).toContainText("restored from its recovery key");
  await expect(
    recovered.panel.getByRole("button", {
      name: "Enable sharing for this book",
    }),
  ).toBeHidden();
  await laptop.close();

  // The key restores nothing for another book, and that browser still needs
  // its own activation to share anything new.
  const stranger = await browser.newContext({ baseURL: APP });
  const elsewhere = await stranger.newPage();
  const unrelated = await openSharing(elsewhere, otherBook());
  await acknowledge(unrelated.panel);
  await unrelated.panel.getByLabel("Book recovery key file").setInputFiles(key);
  await unrelated.panel
    .getByRole("button", { name: "Recover this book" })
    .click();
  await expect(status(unrelated.panel)).toHaveText(
    /belongs to a different book/,
  );
  await expect(
    unrelated.panel.getByRole("button", { name: "Activate sharing" }),
  ).toBeVisible();
  await stranger.close();
});

test("invalid and spent codes are explained, and a lost answer finishes on reload", async ({
  page,
  browser,
}) => {
  const { panel } = await openSharing(page, book());
  await acknowledge(panel);
  const typo = "ABCDE-FGHJK-MNPQR-STVWX";
  await panel.getByLabel("Activation code").fill(typo);
  await panel.getByRole("button", { name: "Activate sharing" }).click();
  await expect(status(panel)).toHaveText(/isn't recognized/);
  await expect(status(panel)).not.toContainText(typo);
  await expect(panel.getByLabel("Activation code")).toBeFocused();

  // The service redeems the code, but the answer never reaches the page.
  const code = issueCode();
  await page.route(`${SERVICE}/v1/activations`, async (route) => {
    await route.fetch();
    await route.abort("failed");
  });
  await panel.getByLabel("Activation code").fill(code);
  await panel.getByRole("button", { name: "Activate sharing" }).click();
  await expect(status(panel)).toHaveText(/can't be reached right now/);
  await page.unrouteAll();
  await page.reload();
  const reloaded = page.getByRole("region", { name: "Sharing with readers" });
  await expect(
    reloaded.getByRole("button", { name: "Enable sharing for this book" }),
  ).toBeVisible();

  // The code was spent once, by this browser; nobody else can use it.
  const second = await browser.newContext({ baseURL: APP });
  const other = await second.newPage();
  const spent = await openSharing(other, book());
  await acknowledge(spent.panel);
  await spent.panel.getByLabel("Activation code").fill(code);
  await spent.panel.getByRole("button", { name: "Activate sharing" }).click();
  await expect(status(spent.panel)).toHaveText(/already been used/);
  await second.close();
});

test("credentials stay out of backups, transfers and the writing database", async ({
  page,
}) => {
  const { panel } = await openSharing(page, book());
  await activateAndEnable(panel);
  await downloadKey(page, panel);
  const secrets = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("the-novel-way-sharing");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const all = (name: string) =>
      new Promise<{ payload: Record<string, unknown> }[]>((resolve, reject) => {
        const request = db.transaction(name).objectStore(name).getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const rows = [...(await all("installation")), ...(await all("bindings"))];
    db.close();
    return rows.flatMap((row) =>
      [row.payload.credential, row.payload.grant].filter(
        (value): value is string => typeof value === "string",
      ),
    );
  });
  expect(secrets).toHaveLength(2);

  // Everything the writing database holds, read natively as the diagnostic does.
  const everything = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("the-novel-way-writing");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const names = [...db.objectStoreNames].filter((name) => name !== "assets");
    const tx = db.transaction(names);
    const rows = await Promise.all(
      names.map(
        (name) =>
          new Promise((resolve, reject) => {
            const request = tx.objectStore(name).getAll();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
          }),
      ),
    );
    db.close();
    return JSON.stringify(rows);
  });
  const href = new URL(page.url()).search;
  await page.goto(`/writing.html${href}`);
  const backup = page.waitForEvent("download");
  await replacement(page)
    .getByRole("button", { name: "Download backup of current book" })
    .click();
  const backupPath = await (await backup).path();
  const exported = page.waitForEvent("download");
  await transfer(page)
    .getByRole("button", { name: "Export JSON (pictures not included)" })
    .click();
  const transferPath = await (await exported).path();
  if (!backupPath || !transferPath) throw new Error("A download is missing.");
  const entries = unzipSync(new Uint8Array(await readFile(backupPath)));
  const files = [
    everything,
    ...Object.values(entries).map((bytes) => strFromU8(bytes)),
    await readFile(transferPath, "utf8"),
  ];
  for (const secret of secrets)
    for (const file of files) expect(file).not.toContain(secret);
});

test("without activation, every page works and nothing contacts the service", async ({
  page,
}) => {
  const sent = watchService(page);
  const { panel, entry } = await openSharing(page, book());
  for (const view of ["writing", "reader", "progress"]) {
    await page.goto(`/${view}.html?entry=${entry}`);
    await expect(page.locator("body")).not.toContainText("Activation code");
  }
  await page.goto(`/beta-reading.html?entry=${entry}`);
  await expect(panel.getByLabel("Activation code")).toBeVisible();
  await expect(panel.locator(".sharing-help")).toContainText(
    "Backups and transfers never include it.",
  );
  await expect(page.locator(".round-local")).toBeHidden();
  expect(sent).toEqual([]);
  for (const width of RELEASE_WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    expect(await smallTargets(page)).toEqual([]);
  }
});
