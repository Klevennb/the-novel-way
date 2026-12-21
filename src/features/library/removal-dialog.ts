/**
 * The explicit confirmation for permanent removal. It names the selected
 * novel and the irreversible scope, and Cancel is the default choice, so
 * Escape, Cancel or closing the dialog changes nothing.
 */
export function createRemovalDialog(host: HTMLElement) {
  const dialog = document.createElement("dialog");
  dialog.className = "removal-dialog";
  dialog.setAttribute("aria-labelledby", "removal-title");
  dialog.setAttribute("aria-describedby", "removal-scope");
  dialog.innerHTML = `<form method="dialog"><h2 id="removal-title"></h2><div id="removal-scope"><p>This deletes its chapters, notes, brainstorming, goal, settings, reading place and restore points from this browser. It cannot be undone.</p><p>Pictures and the cover stay while another novel or recovery copy uses them. Other novels are not changed.</p><p>To keep a copy, restore the novel and download a full backup first.</p></div><button value="cancel" autofocus>Cancel</button> <button value="remove" data-danger>Remove permanently</button></form>`;
  host.append(dialog);
  const heading = dialog.querySelector("h2");
  if (!heading) throw new Error("Missing removal dialog heading");

  /** Settles the open confirmation; at most one is ever pending. */
  let settle: ((removing: boolean) => void) | null = null;
  dialog.addEventListener("close", () => {
    // A close queued by an earlier confirmation can arrive after the next
    // one opened; only a close that leaves the dialog shut counts.
    if (dialog.open) return;
    settle?.(dialog.returnValue === "remove");
  });

  return {
    /** Resolves true only when the author chose Remove permanently. */
    confirm(title: string): Promise<boolean> {
      settle?.(false);
      heading.textContent = `Permanently remove “${title}”?`;
      dialog.returnValue = "";
      dialog.showModal();
      return new Promise((resolve) => {
        settle = (removing) => {
          settle = null;
          resolve(removing);
        };
      });
    },
  };
}
