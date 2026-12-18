import { test, expect } from "./fixtures";

test("competing tabs cannot overwrite a newer revision", async ({
  page,
  context,
}) => {
  await page.goto("/experiments.html");
  const second = await context.newPage();
  await second.goto("/experiments.html");
  const name = `tabs-${Date.now()}`;
  const head = await page.evaluate(async (name) => {
    const repository = window.experiments.createRepository(name);
    try {
      return await repository.create(window.experiments.storageFixture());
    } finally {
      repository.close();
    }
  }, name);
  const results = await Promise.all(
    [page, second].map((tab, index) =>
      tab.evaluate(
        async ({ name, head, index }) => {
          const repository = window.experiments.createRepository(name);
          try {
            await repository.save(head, {
              ...window.experiments.storageFixture(),
              title: `Writer ${index}`,
            });
            return "saved";
          } catch (error) {
            return String(error);
          } finally {
            repository.close();
          }
        },
        { name, head, index },
      ),
    ),
  );
  expect(results.filter((result) => result === "saved")).toHaveLength(1);
  expect(
    results.filter((result) => result.includes("Revision conflict")),
  ).toHaveLength(1);
  const saved = await page.evaluate(async (name) => {
    const repository = window.experiments.createRepository(name);
    const result = await repository.read();
    await repository.destroy();
    return { revision: result.revision, title: result.snapshot.title };
  }, name);
  expect(saved.revision).toBe(1);
  expect(saved.title).toBe(`Writer ${results.indexOf("saved")}`);
});
