import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { overflow, smallTargets } from "./accessibility-audit";
import { bookWith, chapter, paragraph } from "./reader-fixtures";
import {
  activateAndEnable,
  APP,
  downloadKey,
  openSharing,
  SERVICE,
} from "./sharing-helpers";

// The author works in Chicago. Readers may be anywhere.
test.use({ baseURL: APP, screenshot: "off", timezoneId: "America/Chicago" });

/** Stop the sharing service's clock at `now`, or let it run again with null. */
async function serviceClock(now: string | null) {
  const response = await fetch(`${SERVICE}/__test/clock`, {
    method: "PUT",
    body: JSON.stringify({ now }),
  });
  expect(response.status).toBe(204);
}
test.beforeEach(() => serviceClock(null));
test.afterEach(() => serviceClock(null));

/** 5:00 PM in Chicago on March 2, 2030, which is 23:00 UTC. */
const FIRST_DEADLINE = "2030-03-02T17:00";
const FIRST_DEADLINE_UTC = "2030-03-02T23:00:00.000Z";
const IN_CHICAGO = "Saturday, March 2, 2030 at 5:00 PM CST (America/Chicago)";
const IN_TOKYO = "Sunday, March 3, 2030 at 8:00 AM GMT+9 (Asia/Tokyo)";

async function prepare(page: Page) {
  const saved = bookWith([
    chapter("c1", "Quay", [paragraph("p1", "First shared text")]),
    chapter("c2", "Storm", [paragraph("p2", "Second shared text")]),
  ]);
  const { panel } = await openSharing(page, saved);
  await activateAndEnable(panel);
  await downloadKey(page, panel);
  await page.getByLabel("Round name").fill("Spring");
}

async function publish(page: Page, closesAt: string) {
  await page.getByLabel("Closing date").fill(closesAt);
  await page.getByRole("button", { name: "Review and publish…" }).click();
  await page
    .getByRole("button", { name: "Publish round", exact: true })
    .click();
  await expect(page.locator(".round-item-state")).toHaveText("Open");
}

async function invite(page: Page) {
  await page.getByRole("button", { name: "Invite reader…" }).click();
  const dialog = page.getByRole("dialog", { name: "Invite a reader" });
  await dialog.getByLabel("Reader name").fill("Rowan");
  await dialog.getByRole("button", { name: "Create personal link" }).click();
  const field = dialog.getByLabel("Personal link", { exact: true });
  await expect(field).toHaveValue(/\/beta-reader\.html#/);
  const link = await field.inputValue();
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  return link;
}

async function schedule(page: Page, action: RegExp, closesAt: string) {
  await page.getByRole("button", { name: action }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: /closing date/i }).fill(closesAt);
  await dialog
    .getByRole("button", { name: /Save closing date|Reopen round/ })
    .click();
  return dialog;
}

test("a closing date set at setup is shown in each time zone, and the service clock ends access at it", async ({
  page,
  browser,
}) => {
  await prepare(page);
  await expect(page.locator("#round-closes-help")).toContainText(
    "America/Chicago",
  );
  await expect(page.locator("#round-closes-help")).toContainText(
    "Closing the round yourself also ends all reader access",
  );
  await page.getByLabel("Closing date").fill(FIRST_DEADLINE);
  await page.getByRole("button", { name: "Review and publish…" }).click();
  const confirmation = page.locator("#round-confirm");
  await expect(confirmation).toContainText(IN_CHICAGO);
  await expect(confirmation).toContainText(
    "Readers lose all access then, including withdrawing feedback",
  );
  await page
    .getByRole("button", { name: "Publish round", exact: true })
    .click();
  const item = page.locator(".round-item");
  await expect(item).toContainText(`Closes: ${IN_CHICAGO}`);
  const link = await invite(page);

  const tokyo = await browser.newContext({ timezoneId: "Asia/Tokyo" });
  try {
    const reader = await tokyo.newPage();
    // An hour before the deadline, on both clocks.
    await reader.clock.install({ time: new Date("2030-03-02T22:00:00Z") });
    await serviceClock("2030-03-02T22:00:00.000Z");
    await reader.goto(link);
    await expect(reader.locator(".welcome")).toContainText(
      `Closes ${IN_TOKYO}`,
    );
    await expect(reader.locator(".welcome")).toContainText(
      "Once it closes, you can no longer read or withdraw feedback.",
    );
    await reader.getByRole("button", { name: "Start reading" }).click();
    await expect(reader.getByRole("article", { name: "Quay" })).toBeVisible();

    await serviceClock("2030-03-02T22:59:59.999Z");
    await reader.getByRole("button", { name: "Next chapter" }).click();
    await expect(reader.getByRole("article", { name: "Storm" })).toBeVisible();

    // At the deadline the open page asks again and is turned away.
    await serviceClock(FIRST_DEADLINE_UTC);
    await reader.clock.fastForward("01:00:00");
    await expect(reader.getByRole("alert")).toContainText(
      "This round is closed. You can no longer read it or withdraw feedback.",
    );
    await expect(reader.locator("body")).not.toContainText(
      /Second shared text|Storm|Rowan/,
    );
  } finally {
    await tokyo.close();
  }

  // The author's tab still shows it open; the service decides.
  await expect(page.locator(".round-item-state")).toHaveText("Open");
  const dialog = await schedule(
    page,
    /Change closing date/,
    "2030-03-05T12:00",
  );
  await expect(dialog).toHaveCount(0);
  await expect(page.locator("#round-dashboard-status")).toContainText(
    "This round has closed, so nothing was changed.",
  );
  await expect(page.locator(".round-item-state")).toHaveText("Closed");
  await expect(item).toContainText("Closed at its closing date, Mar 2, 2030");
});

test("an expired round reopens with a new deadline, and a stale tab cannot overwrite a newer one", async ({
  page,
  context,
}) => {
  await prepare(page);
  await publish(page, FIRST_DEADLINE);
  const link = await invite(page);
  await serviceClock("2030-03-04T12:00:00.000Z");
  await page.reload();
  const item = page.locator(".round-item");
  await expect(page.locator(".round-item-state")).toHaveText("Closed");

  const reopen = await schedule(page, /Reopen round/, "2030-03-01T10:00");
  await expect(reopen.getByRole("alert")).toContainText(
    "already passed by the sharing service's clock",
  );
  await expect(reopen).toContainText(
    "Reopening restores access for the readers you invited, with the same links.",
  );
  await reopen.getByLabel("New closing date").fill("2030-03-09T12:00");
  await reopen.getByRole("button", { name: "Reopen round" }).click();
  const status = page.locator("#round-dashboard-status");
  await expect(status).toContainText(
    "“Spring” is open again. It closes Saturday, March 9, 2030 at 12:00 PM CST (America/Chicago).",
  );
  await expect(page.locator(".round-item-state")).toHaveText("Open");
  await expect(item).toContainText("Reopened");
  await expect(item).toContainText("1 reader invited");

  const reader = await context.newPage();
  await reader.goto(link);
  await reader.getByRole("button", { name: "Start reading" }).click();
  await expect(reader.getByRole("article", { name: "Quay" })).toBeVisible();
  await reader.close();

  const stale = await context.newPage();
  await stale.goto(page.url());
  await expect(stale.locator(".round-item-state")).toHaveText("Open");
  await page.getByRole("button", { name: /Change closing date/ }).click();
  await expect(page.getByRole("dialog").getByLabel("Closing date")).toHaveValue(
    "2030-03-09T12:00",
  );
  await page.keyboard.press("Escape");
  await schedule(page, /Change closing date/, "2030-03-12T12:00");
  await expect(status).toContainText(
    "“Spring” is still open. It closes Tuesday, March 12, 2030 at 12:00 PM CDT (America/Chicago).",
  );

  await schedule(stale, /Change closing date/, "2030-03-20T12:00");
  await expect(stale.locator("#round-dashboard-status")).toContainText(
    "This round was changed in another window or browser, so nothing was changed here.",
  );
  await expect(stale.locator(".round-item")).toContainText(
    "Tuesday, March 12, 2030",
  );
  await schedule(stale, /Change closing date/, "");
  await expect(stale.locator("#round-dashboard-status")).toContainText(
    "It has no closing date.",
  );
  await page.reload();
  await expect(item).toContainText(
    "No closing date. The round stays open until you close it.",
  );

  await page.setViewportSize({ width: 360, height: 720 });
  await page.getByRole("button", { name: /Change closing date/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  expect(await smallTargets(page)).toEqual([]);
  await stale.close();
});

test("a closing date that has passed is refused before anything is uploaded", async ({
  page,
}) => {
  await prepare(page);
  const field = page.getByLabel("Closing date");
  await field.fill("2020-01-01T10:00");
  await page.getByRole("button", { name: "Review and publish…" }).click();
  await expect(page.locator("#round-closes-error")).toHaveText(
    "Choose a closing date in the future.",
  );
  await expect(field).toBeFocused();
  await expect(page.locator("#round-confirm")).toBeHidden();

  await field.fill(FIRST_DEADLINE);
  await page.getByRole("button", { name: "Review and publish…" }).click();
  await expect(page.locator("#round-confirm")).toBeVisible();
  // Changing the date withdraws the confirmation.
  await field.fill("2030-03-02T18:00");
  await expect(page.locator("#round-confirm")).toBeHidden();
  await page.getByRole("button", { name: "Review and publish…" }).click();
  await serviceClock("2030-03-03T00:00:00.000Z");
  await page
    .getByRole("button", { name: "Publish round", exact: true })
    .click();
  await expect(page.locator("#round-publish-status")).toContainText(
    "The closing date passed before the round was published, so nothing was uploaded.",
  );
  await expect(page.locator("#round-confirm")).toBeHidden();
  await expect(page.locator("#round-dashboard-empty")).toBeVisible();

  await serviceClock(null);
  await page.getByRole("button", { name: "Review and publish…" }).click();
  await page
    .getByRole("button", { name: "Publish round", exact: true })
    .click();
  await expect(page.locator(".round-item-state")).toHaveText("Open");
});
