import { z } from "zod";
import { printBookSchema } from "./model";
import { prepareFonts } from "./fonts";
import { renderBook } from "./render-book";
import { validatePictures } from "./validate-pictures";

const request = z.strictObject({
  book: printBookSchema,
  starts: z.record(z.string(), z.number().int().positive()),
});
const ready = prepareFonts();
self.onmessage = async (event: MessageEvent<unknown>) => {
  try {
    await ready;
    const parsed = request.parse(event.data);
    await validatePictures(parsed.book.assets);
    const bytes = await renderBook(parsed.book, parsed.starts);
    self.postMessage({ kind: "success", bytes }, { transfer: [bytes] });
  } catch (error) {
    self.postMessage({
      kind: "error",
      message:
        error instanceof Error ? error.message : "PDF generation failed.",
    });
  }
};
