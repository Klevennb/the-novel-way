import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import type { Locator, Page } from "@playwright/test";
import type { SavedWritingBook } from "../../src/features/book";
import type { PictureAsset } from "../../src/features/media";
import { expect } from "./fixtures";
import { seedBook } from "./reader-fixtures";

/** The app built with a sharing service, and that local service. */
export const APP = "http://127.0.0.1:4174";
export const SERVICE = "http://127.0.0.1:8788";

/** Issue codes with the operator's command, against the local service. */
export function issueCode(): string {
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
export function watchService(page: Page) {
  const sent: string[] = [];
  page.on("request", (request) => {
    if (request.url().startsWith(SERVICE))
      sent.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  return sent;
}

export async function openSharing(
  page: Page,
  saved: SavedWritingBook,
  assets: PictureAsset[] = [],
) {
  await seedBook(page, saved, assets, undefined, APP);
  await page.goto("/");
  const href = await page.locator("#shelf a").last().getAttribute("href");
  const entry = new URL(href ?? "", APP).searchParams.get("entry");
  await page.goto(`/beta-reading.html?entry=${entry}`);
  const panel = page.getByRole("region", { name: "Sharing with readers" });
  await expect(panel.locator("#sharing-checking")).toBeHidden();
  return { panel, entry };
}

export const status = (panel: Locator) => panel.getByRole("status");
export const acknowledge = (panel: Locator) =>
  panel
    .getByLabel(
      "I understand that the service's administrators could read what I share.",
    )
    .check();

export async function activateAndEnable(panel: Locator) {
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

export async function downloadKey(page: Page, panel: Locator) {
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
