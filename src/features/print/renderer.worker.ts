import { z } from "zod";
import { printInputSchema } from "./print-input";
import { prepareFonts } from "./fonts";
import { notePlanSchema } from "./note-plan";
import { stylesFor } from "./print-styles";
import { renderBook } from "./render-book";
import { layoutNotes } from "./render-notes";
import { validatePictures } from "./validate-pictures";

const request = z.strictObject({
  input: printInputSchema,
  starts: z.record(z.string(), z.number().int().positive()),
  plan: notePlanSchema,
});
const ready = prepareFonts();
self.onmessage = async (event: MessageEvent<unknown>) => {
  try {
    await ready;
    const parsed = request.parse(event.data);
    await validatePictures(parsed.input.pictures);
    const { manuscript, layout } = parsed.input;
    const notes = layoutNotes(manuscript, stylesFor(layout), layout);
    const bytes = await renderBook(
      parsed.input,
      parsed.starts,
      parsed.plan,
      notes,
    );
    const lines = Object.fromEntries(
      [...notes.entries].map(([key, entry]) => [key, entry.lines.length]),
    );
    self.postMessage({ kind: "success", bytes, lines }, { transfer: [bytes] });
  } catch (error) {
    self.postMessage({
      kind: "error",
      message:
        error instanceof Error ? error.message : "PDF generation failed.",
    });
  }
};
