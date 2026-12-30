import { reminderNotice, type BackupReminder } from "./backup-reminder";

/**
 * A quiet line in the save bar while a backup is due, with a link that
 * takes the author to Download full backup. It only reports; the backup
 * itself, and its confirmation, stay in the Book backup section.
 */
export function renderBackupNotice(
  slot: HTMLElement,
  reminder: BackupReminder,
  target: HTMLElement,
): void {
  const text = reminderNotice(reminder);
  slot.hidden = !text;
  if (!text) {
    slot.replaceChildren();
    return;
  }
  const link = document.createElement("a");
  link.href = `#${target.id}`;
  link.textContent = "Go to backup";
  link.addEventListener("click", (event) => {
    event.preventDefault();
    target.scrollIntoView({ block: "center" });
    target.focus({ preventScroll: true });
  });
  slot.replaceChildren(`${text} `, link);
}
