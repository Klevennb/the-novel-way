import type { EditingWorkspace, WritingView } from "../../features/book";

export function protectWritingLifecycle(
  workspace: EditingWorkspace,
  view: WritingView,
): () => void {
  const warn = (event: BeforeUnloadEvent) => {
    if (!view.hasUnsafeWork()) return;
    event.preventDefault();
    event.returnValue = "";
  };
  const flush = () => {
    if (document.visibilityState === "hidden") void workspace.session.flush();
  };
  const release = () => {
    if (!view.hasUnsafeWork()) void workspace.release();
  };
  const resume = () => {
    void workspace.refresh();
  };
  window.addEventListener("beforeunload", warn);
  document.addEventListener("visibilitychange", flush);
  window.addEventListener("pagehide", release);
  window.addEventListener("pageshow", resume);
  return () => {
    window.removeEventListener("beforeunload", warn);
    document.removeEventListener("visibilitychange", flush);
    window.removeEventListener("pagehide", release);
    window.removeEventListener("pageshow", resume);
  };
}
