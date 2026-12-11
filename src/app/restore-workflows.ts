import {
  recoverChapter,
  type EditingWorkspace,
  type WritingPorts,
} from "../features/book";
import type { RecoveryRecord, RestorePointStore } from "../features/recovery";

export interface RestoreWorkflowPorts {
  workspace(): EditingWorkspace | undefined;
  /** True while the editor holds work that cannot be saved yet. */
  hasUnsafeWork(): boolean;
  points: Pick<RestorePointStore, "pin">;
  writing: WritingPorts;
}

const notEditable = () =>
  new Error(
    "Take editing control before changing the book. Nothing was changed.",
  );

/** Flush and return the writable session, refusing unsaved editor work. */
async function writableSession(ports: RestoreWorkflowPorts, action: string) {
  const workspace = ports.workspace();
  if (!workspace) throw notEditable();
  await workspace.session.flush();
  if (ports.hasUnsafeWork())
    throw new Error(
      `Save or download your unsaved draft before ${action}. Nothing was changed.`,
    );
  const committed = workspace.session.committed;
  if (!committed || workspace.session.state.access !== "editable")
    throw notEditable();
  return { session: workspace.session, committed };
}

async function saveQueued(session: EditingWorkspace["session"]): Promise<void> {
  await session.flush();
  if (session.status !== "saved")
    throw new Error(
      `Save or download your unsaved draft: ${session.state.error ?? "the change was not saved."}`,
    );
}

/**
 * Recover one chapter: check the recovery applies, pin the committed book,
 * then save the recovery through the fenced session queue. A failed save
 * keeps both the pinned point and the queued draft for retry.
 */
export async function recoverChapterFromPoint(
  ports: RestoreWorkflowPorts,
  record: RecoveryRecord,
  chapterId: string,
): Promise<void> {
  const { session, committed } = await writableSession(
    ports,
    "recovering a chapter",
  );
  // Refuse before preserving anything when the recovery cannot apply.
  recoverChapter(committed.book, record.saved.book, chapterId, ports.writing);
  await ports.points.pin(
    committed,
    "pre-chapter-recovery",
    ports.writing.now(),
  );
  session.recoverChapter(record.saved.book, chapterId);
  await saveQueued(session);
}

/** Permanently remove eligible trash, saved like any other change. */
export async function purgeExpiredTrash(
  ports: RestoreWorkflowPorts,
): Promise<number> {
  const { session } = await writableSession(
    ports,
    "removing trash permanently",
  );
  const removed = session.purgeExpiredTrash();
  await saveQueued(session);
  return removed;
}
