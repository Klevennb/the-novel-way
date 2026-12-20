import type { Page } from "@playwright/test";

/** Single-book journeys resolve their fixture through the public bookshelf. */
export async function openBook(
  page: Page,
  view: "writing" | "reader" | "print" | "progress" = "writing",
  base = "http://127.0.0.1:4173",
) {
  const url = new URL("/" + view + ".html", base);
  const current = new URL(page.url());
  const entry = current.searchParams.get("entry");
  if (current.origin === url.origin && entry)
    url.searchParams.set("entry", entry);
  else {
    await page.goto(new URL("/", base).href);
    const card = page.locator("#shelf a").last();
    await card.waitFor();
    const destination = await card.getAttribute("href");
    if (!destination) throw new Error("Missing fixture destination");
    if (destination === "/setup.html")
      return page.goto(new URL(destination, base).href);
    url.search = new URL(destination, base).search;
  }
  return page.goto(url.href);
}
