import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Plugin } from "vite";
import { STORAGE_VERSIONS } from "../src/shared/primitives/storage-versions.js";

// Inspect the final output, including public files and worker/font resources
// emitted outside Rollup's main bundle. New features are included automatically.
export function offlineBuild(): Plugin {
  let directory = "";
  return {
    name: "versioned-offline-assets",
    apply: "build",
    configResolved(config) {
      directory = path.resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      const files = (
        await readdir(directory, { recursive: true, withFileTypes: true })
      )
        .filter((entry) => entry.isFile() && entry.name !== "offline-worker.js")
        .map((entry) =>
          path
            .relative(directory, path.join(entry.parentPath, entry.name))
            .replaceAll("\\", "/"),
        )
        .sort();
      const hash = createHash("sha256");
      const assets: { url: string; hash: string }[] = [];
      const template = await readFile(
        new URL("./offline-worker.js", import.meta.url),
        "utf8",
      );
      hash.update(template);
      hash.update(JSON.stringify(STORAGE_VERSIONS));
      for (const file of files) {
        const bytes = await readFile(path.join(directory, file));
        hash.update(file);
        hash.update(bytes);
        assets.push({
          url: `/${file}`,
          hash: createHash("sha256").update(bytes).digest("hex"),
        });
      }
      const worker = template
        .replace('"__VERSION__"', JSON.stringify(hash.digest("hex")))
        .replace('["__ASSETS__"]', JSON.stringify(assets));
      const compatibleWorker = worker.replace(
        '"__STORAGE_VERSIONS__"',
        JSON.stringify(STORAGE_VERSIONS),
      );
      await writeFile(
        path.join(directory, "offline-worker.js"),
        compatibleWorker,
      );
    },
  };
}
