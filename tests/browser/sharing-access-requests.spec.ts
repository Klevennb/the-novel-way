import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { linkFor, prepare, publish } from "./general-link-helpers";
import { APP, SERVICE, watchService } from "./sharing-helpers";
import { overflow, smallTargets } from "./accessibility-audit";

test.use({ baseURL: APP, screenshot: "off" });

async function apply(page: Page, link: string, introduction: string) {
  const sent = watchService(page);
  await page.goto(link);
  await expect(page.getByRole("main")).not.toContainText(
    /Boats in the mist|Harbour/,
  );
  const name = page.getByLabel("Your name");
  await name.fill("Lee");
  await page.getByLabel("Introduction").fill(introduction);
  await page.getByRole("button", { name: "Review request" }).click();
  const preview = page.getByRole("region", { name: "Review your request" });
  await expect(preview).toContainText("Lee");
  await expect(preview).toContainText(introduction || "No introduction");
  await expect(preview).toContainText(/author.*decide/i);
  await preview.getByRole("button", { name: "Edit request" }).click();
  await expect(name).toHaveValue("Lee");
  await page.getByRole("button", { name: "Review request" }).click();
  expect(sent).toEqual(["GET /v1/general"]);
  await preview.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByRole("status")).toContainText(/pending/i);
  await expect(page.getByRole("article")).toHaveCount(0);
}

test("same-name applicants check their own decisions and only the approved browser can read", async ({
  page,
  browser,
}) => {
  await prepare(page);
  const link = await linkFor(page, 1, false, true);
  const first = await browser.newContext({
    viewport: { width: 360, height: 720 },
  });
  const other = await browser.newContext();
  try {
    const lee = await first.newPage();
    const second = await other.newPage();
    const intro = "I love mysteries.\n<em>And boats!</em>";
    await apply(lee, link, intro);
    await apply(second, link, "");
    await lee.goto(link);
    await expect(lee.getByRole("status")).toContainText(/pending/i);
    await expect(
      lee.getByRole("button", { name: "Start reading" }),
    ).toHaveCount(0);
    expect(await overflow(lee)).toBeLessThanOrEqual(0);
    expect(await smallTargets(lee)).toEqual([]);
    await page.reload();
    const round = page.locator(".round-item");
    await expect(round).toContainText("2 pending requests");
    await round.getByRole("button", { name: "Access requests…" }).click();
    const queue = page.getByRole("dialog", { name: "Access requests" });
    const request = queue
      .getByRole("listitem")
      .filter({ hasText: "mysteries" });
    await expect(request).toContainText(intro);
    await expect(queue.getByRole("listitem")).toHaveCount(2);
    for (const name of ["Approve", "Decline"]) {
      await expect(
        request.getByRole("button", { name }),
      ).toHaveAccessibleDescription(/Lee Requested .*I love mysteries/);
    }
    await page.route(
      SERVICE + "/v1/books/*/rounds/*/requests",
      async (route) => {
        await route.fetch();
        await route.abort();
      },
      { times: 1 },
    );
    await request.getByRole("button", { name: "Approve" }).click();
    await expect(queue.getByRole("alert")).toContainText(/try again/i);
    await request.getByRole("button", { name: "Approve" }).click();
    await expect(queue.getByRole("listitem")).toHaveCount(1);
    await queue.getByRole("button", { name: "Decline" }).click();
    await expect(queue).toContainText("No pending requests");
    await queue.getByRole("button", { name: "Done" }).click();
    await expect(round).toContainText("1 of 1 places");
    await second.goto(link);
    await expect(second.getByRole("status")).toContainText(/declined/i);
    await expect(second.getByRole("main")).not.toContainText(
      /mysteries|Harbour|Boats in the mist/,
    );
    await expect(
      second.getByRole("button", { name: "Start reading" }),
    ).toHaveCount(0);
    await lee.getByRole("button", { name: "Check again" }).click();
    await expect(lee.locator(".disclosure")).toContainText(/approved/i);
    await lee.getByRole("button", { name: "Start reading" }).click();
    await expect(lee.getByRole("article")).toContainText("Boats in the mist.");
    await lee.goto(link);
    await expect(lee.locator(".disclosure")).toContainText("Reading as Lee");
  } finally {
    await first.close();
    await other.close();
  }
});

test("a request is shown only in its own round and a stale approval cannot reopen a closed round", async ({
  page,
  browser,
}) => {
  await prepare(page);
  const spring = await linkFor(page, 2, false, true);
  await publish(page, "Summer readers");
  await linkFor(page, 2, false, true);
  const context = await browser.newContext();
  try {
    const reader = await context.newPage();
    await apply(reader, spring, "Spring only");
    const rounds = page.locator(".round-item");
    const requests = page.getByRole("dialog", { name: "Access requests" });
    await rounds
      .last()
      .getByRole("button", { name: "Access requests…" })
      .click();
    await expect(requests).toContainText("No pending requests");
    await requests.getByRole("button", { name: "Done" }).click();
    const closing = await page.context().newPage();
    await closing.goto(page.url());
    await rounds
      .first()
      .getByRole("button", { name: "Access requests…" })
      .click();
    await expect(requests).toContainText("Spring only");
    const first = closing.locator(".round-item").first();
    await first.getByRole("button", { name: "Close round…" }).click();
    await first
      .getByRole("button", { name: "Close round", exact: true })
      .click();
    await expect(first.locator(".round-item-state")).toHaveText("Closed");
    await requests.getByRole("button", { name: "Approve" }).click();
    await expect(requests.getByRole("alert")).toContainText(/closed/i);
    await expect(first).toContainText("1 pending request");
    await first.getByRole("button", { name: "Access requests…" }).click();
    const closedList = closing.getByRole("dialog", { name: "Access requests" });
    await expect(closedList).toContainText("Spring only");
    await expect(closedList).toContainText(/reopen/i);
    await expect(
      closedList.getByRole("button", { name: /Approve|Decline/ }),
    ).toHaveCount(0);
    await reader.goto(spring);
    await expect(reader.getByRole("alert")).toContainText(/closed/i);
    await expect(reader.getByRole("article")).toHaveCount(0);
  } finally {
    await context.close();
  }
});
