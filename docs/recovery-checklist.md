# Manual recovery checklist

For authors and maintainers of the first browser release (Chrome and Firefox).
Each step keeps existing writing. None of them clears browser data. Work
through a section from the top and stop when the book is safe.

## A novel is missing from My Novels

Open **Trash** beside **Import novel**. If the novel is listed, choose
**Restore**. Restoring returns the same novel with everything it held. Do not
import a backup over it first. An import adds a separate copy and leaves the
trashed novel unchanged.

A novel removed permanently from Trash cannot be recovered in the browser.
Its links show **This novel is not in your library**. Import a full backup
or JSON transfer of it, if you kept one, to add it again as a new novel.

## Before anything risky

If you use a custom cover, keep a full backup. Check that the import preview
reports the cover and the restored card shows it. A JSON transfer carries
only omitted file details. If the image is unavailable, keep your original
backup and choose **Change cover** in **Book details** to supply the file.

Do this before upgrading a saved book, changing browsers, computers or hosting
origin, clearing site data, or replacing an existing novel. Starting another
novel leaves existing books on the shelf.

1. Writing saves automatically: wait until the status reads **Saved**. Close
   other app tabs, or choose **Release editing control** in them.
2. Choose **Download full backup**. Keep the `.novelway` file outside the
   browser, for example on another drive or a cloud folder you control.
3. To check the file in a fresh browser profile, choose **Import novel** on
   **My Novels**. Verify the preview, choose **Add novel**, then inspect the
   writing, notes and pictures. Your original profile stays unchanged.
4. A **JSON transfer** is not a backup: it leaves out picture files.

## A save failed or the status stays "Save failed"

1. Do not close the tab. The unsaved text is still in the editor.
2. Choose **Retry save**. If it fails again, choose **Download recovery copy**.
   The JSON file holds the latest in-memory chapter, notes and activity.
3. If storage is full, open **Storage and cleanup** to check capacity. Request
   **Persistent storage** or review the explicit cleanup choices. Nothing is
   removed automatically.
4. After saving succeeds, download a new full backup.

## Another tab changed the book (conflict)

1. The page shows **Your draft needs recovery**, with your draft beside the
   committed chapter.
2. Choose **Download draft and use saved version**. Keep the downloaded draft
   and copy anything you need back into the chapter.
3. Only one tab can edit a particular novel. To write elsewhere, use **Release editing control**
   in the first tab and **Take editing control** in the second.

## Something was removed by mistake

1. A removed chapter is under **Organize chapters → Chapter trash**.
   **Restore** returns its writing, notes, status and target.
2. A removed idea card, connection, map branch or map is in **Board trash** or
   **Map trash**.
3. Earlier versions of a chapter or the whole book are under **Restore
   points** (**Restore whole book**, or recover one chapter). The current book
   is pinned first, so the restore itself can be undone.
4. Importing a full backup on **My Novels** adds an independent copy for
   comparison. A restore inside **Book backup** replaces only the open
   novel and pins its previous state first.

## The book opens read-only, upgrades, or needs a newer app

1. For an older saved book, download a full backup, close other tabs and
   choose **Upgrade saved book**. If upgrading is interrupted, the original
   stays read-only and nothing retries on launch. Review staged copies under
   **Book backup**, or retry explicitly.
2. Newer or unknown data needs a compatible app version. Do not edit, clear or
   "repair" it.
3. If the database cannot open, choose **Download storage diagnostic**. It is a
   read-only copy for support, including picture bytes, but it is not an
   importable backup. Keep the browser data until recovery is complete.

## Offline, after an update, or the app does not load

1. Online, open `/` and wait for **Ready to reopen offline on this
   device** before relying on offline use.
2. Updates wait until every app tab closes. Save, close all app tabs, reopen.
3. If the page cannot load, reconnect and reload. If an essential file is
   missing, the recovery page explains how to retry. Book storage is separate
   from cached app files and is not removed by an update.

## Pictures are missing

1. "Not included in the book transfer": select the picture and choose
   **Reattach picture file…** in the Pictures panel. Its caption, alt text,
   notes and position are kept.
2. "Picture file unavailable": reattach the file or restore a full backup that
   contains it. A PDF stops with the same instructions rather than omitting it.

## Moving to another browser, computer or host

1. In the old place, save, then download a full backup.
2. On the new **My Novels** page, use **Import novel** to add the backup.
   Check the chapters, notes, pictures and the PDF.
3. Keep the old profile until you have checked the new copy. Browser storage
   belongs to one browser profile and one exact origin (scheme, host and port).
