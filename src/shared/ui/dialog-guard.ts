export interface DialogGuard {
  /** Whether closing now would lose something the author entered. */
  dirty(): boolean;
  /** Closing was refused: tell the author how to keep or discard it. */
  refused(): void;
}

/**
 * Keeps a modal dialog open while it holds entries that closing would lose.
 *
 * Escape is refused on keydown, before the browser turns it into a close
 * request: browsers may ignore a cancelled `cancel` event after repeated
 * presses and close anyway. A close that still gets through, such as a
 * system back gesture, reopens the dialog with its entries intact. The
 * dialog's own buttons close it deliberately by making `dirty` false first.
 */
export function guardDialogEntries(
  dialog: HTMLDialogElement,
  guard: DialogGuard,
): void {
  dialog.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.isComposing || !guard.dirty()) return;
    event.preventDefault();
    guard.refused();
  });
  dialog.addEventListener("cancel", (event) => {
    if (!guard.dirty()) return;
    event.preventDefault();
    guard.refused();
  });
  dialog.addEventListener("close", () => {
    if (!guard.dirty() || !dialog.isConnected) return;
    dialog.showModal();
    guard.refused();
  });
}
