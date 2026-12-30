import type { EditingWorkspace, WritingView } from "../../features/book";

export function protectWritingLifecycle(
  workspace: EditingWorkspace,
  view: WritingView,
): () => void {
  const warn = (event: BeforeUnloadEvent) => {
    const unsafe = view.hasUnsafeWork();
    // A deliberate navigation permit applies to this unload attempt only.
    // Another listener/browser may cancel it, leaving this page alive.
    view.resume();
    if (!unsafe) return;
    event.preventDefault();
    event.returnValue = "";
  };
  const flush = () => {
    if (document.visibilityState !== "hidden") return;
    view.rememberPlace();
    void workspace.session.flush();
  };
  const release = () => {
    view.rememberPlace();
    if (!view.hasUnsafeWork()) void workspace.release();
  };
  const resume = () => {
    view.resume();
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
