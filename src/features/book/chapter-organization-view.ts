import type { WritingSession } from "./writing-session";
import { orderedChapters } from "./writing-book";
import type { ChapterCommand } from "./chapter-commands";

/** Authoring controls use only the session; raw form drafts remain recoverable. */
export function mountChapterOrganizationView(
  root: HTMLElement,
  session: WritingSession,
  ports: { scheduleSave(): void; canChange(): boolean; draftChanged(): void },
) {
  root.innerHTML = `<details><summary>Organize chapters</summary>
    <form data-create><label for="new-chapter-title">New chapter title</label><input id="new-chapter-title" required><button>Create chapter</button></form>
    <form data-group><label for="new-act-title">New act title</label><input id="new-act-title" required><button>Create act</button></form>
    <p data-empty></p><ol aria-label="Manuscript chapter order"></ol><p data-groups></p>
    <form data-edit><label for="chapter-title">Chapter title</label><input id="chapter-title" required>
    <label for="chapter-status">Chapter status</label><select id="chapter-status"><option>Not started</option><option>Drafting</option><option>Revising</option><option>Complete</option></select>
    <label for="chapter-target">Chapter word target (optional)</label><input id="chapter-target" type="number" min="1" step="1"><button>Save chapter details</button></form>
    <label for="chapter-act">Chapter act</label><select id="chapter-act"></select>
    <div data-actions><button data-up>Move chapter up</button><button data-down>Move chapter down</button><button data-remove>Remove chapter</button></div>
    <p>Removed chapters stay in trash with their writing and notes.</p><h3>Chapter trash</h3><ul data-trash></ul><p data-message role="alert"></p></details>`;
  function element<T extends HTMLElement>(selector: string): T {
    const found = root.querySelector<T>(selector);
    if (!found) throw new Error(`Missing chapter control: ${selector}`);
    return found;
  }
  const newTitle = element<HTMLInputElement>("#new-chapter-title");
  const newAct = element<HTMLInputElement>("#new-act-title");
  const title = element<HTMLInputElement>("#chapter-title");
  const status = element<HTMLSelectElement>("#chapter-status");
  const target = element<HTMLInputElement>("#chapter-target");
  const act = element<HTMLSelectElement>("#chapter-act");
  let dirty = false;
  let draftChapterId: string | undefined;
  let draftBookId: string | undefined;
  let dragId: string | undefined;
  const hasUnsafeWork = () => dirty || !!newTitle.value || !!newAct.value;
  const run = (command: ChapterCommand) => {
    try {
      if (session.state.access !== "editable" || session.state.conflict)
        throw new Error(
          "Take editing control before changing chapters. Your entered details are retained.",
        );
      if (draftBookId && draftBookId !== session.state.book.id)
        throw new Error(
          "These details belong to another book. Download a recovery copy before continuing.",
        );
      if (!ports.canChange())
        throw new Error(
          "Save or recover pending chapter text and notes before organizing chapters.",
        );
      session.changeChapters(command);
      element("[data-message]").textContent = "";
      ports.scheduleSave();
      return true;
    } catch (error) {
      element("[data-message]").textContent =
        error instanceof Error
          ? error.message
          : "The chapter change failed. Your draft is retained.";
      return false;
    }
  };
  element("[data-create]").addEventListener("submit", (event) => {
    event.preventDefault();
    if (run({ kind: "create", title: newTitle.value })) {
      newTitle.value = "";
      if (!hasUnsafeWork()) draftBookId = undefined;
      ports.draftChanged();
    }
  });
  element("[data-group]").addEventListener("submit", (event) => {
    event.preventDefault();
    if (run({ kind: "create-group", title: newAct.value })) {
      newAct.value = "";
      if (!hasUnsafeWork()) draftBookId = undefined;
      ports.draftChanged();
    }
  });
  element("[data-edit]").addEventListener("input", () => {
    if (!dirty && session.hasActiveChapter)
      draftChapterId = session.activeChapter.id;
    draftBookId ??= session.state.book.id;
    dirty = true;
    ports.draftChanged();
  });
  element("[data-edit]").addEventListener("submit", (event) => {
    event.preventDefault();
    if (
      !session.hasActiveChapter ||
      (draftChapterId && draftChapterId !== session.activeChapter.id)
    ) {
      element("[data-message]").textContent =
        "These details belong to a different chapter. Download a recovery copy before continuing.";
      return;
    }
    const chosenStatus = (
      ["Not started", "Drafting", "Revising", "Complete"] as const
    ).find((value) => value === status.value);
    if (!chosenStatus) return;
    if (
      run({
        kind: "update",
        id: session.activeChapter.id,
        title: title.value,
        status: chosenStatus,
        wordTarget: target.value === "" ? null : Number(target.value),
      })
    ) {
      dirty = false;
      draftChapterId = undefined;
      if (!hasUnsafeWork()) draftBookId = undefined;
      ports.draftChanged();
    }
  });
  for (const input of [newTitle, newAct])
    input.addEventListener("input", () => {
      draftBookId ??= session.state.book.id;
      if (!hasUnsafeWork()) draftBookId = undefined;
      ports.draftChanged();
    });
  act.addEventListener("change", () => {
    if (session.hasActiveChapter)
      run({
        kind: "assign-group",
        id: session.activeChapter.id,
        groupId: act.value || null,
      });
    render();
  });
  for (const direction of ["up", "down"] as const)
    element(`[data-${direction}]`).addEventListener("click", () => {
      if (session.hasActiveChapter)
        run({ kind: "move", id: session.activeChapter.id, direction });
    });
  element("[data-remove]").addEventListener("click", () => {
    if (!dirty && session.hasActiveChapter)
      run({ kind: "remove", id: session.activeChapter.id });
  });
  let structureKey = "";
  function render() {
    const { book, access, conflict } = session.state;
    const chapters = orderedChapters(book);
    const current = session.hasActiveChapter
      ? session.activeChapter
      : undefined;
    const editable = access === "editable" && !conflict;
    element("[data-empty]").textContent = chapters.length
      ? "Drag a chapter or use Move chapter up/down to change its position."
      : "Your manuscript has no chapters. Create a chapter or restore one from trash.";
    element("[data-edit]").hidden =
      act.hidden =
      element("[data-actions]").hidden =
        !current;
    if (!dirty) {
      title.value = current?.title ?? "";
      status.value = current?.status ?? "Not started";
      target.value = current?.wordTarget?.toString() ?? "";
    }
    const key = JSON.stringify([
      chapters.map(({ id, title }) => ({ id, title })),
      book.groups,
      book.trash,
      editable,
    ]);
    if (structureKey !== key) {
      structureKey = key;
      const list = element<HTMLOListElement>("ol");
      list.replaceChildren();
      for (const chapter of chapters) {
        const row = document.createElement("li");
        row.textContent = chapter.title;
        row.draggable = !!editable;
        row.addEventListener("dragstart", () => {
          dragId = chapter.id;
        });
        row.addEventListener("dragover", (event) => event.preventDefault());
        row.addEventListener("drop", (event) => {
          event.preventDefault();
          if (!dragId || dirty) return;
          // Each move is an ordinary validated session command.
          const ids = orderedChapters(session.state.book).map(
            (item) => item.id,
          );
          const from = ids.indexOf(dragId),
            to = ids.indexOf(chapter.id);
          for (let step = 0; step < Math.abs(to - from); step++)
            if (
              !run({
                kind: "move",
                id: dragId,
                direction: to < from ? "up" : "down",
              })
            )
              break;
          dragId = undefined;
        });
        list.append(row);
      }
      act.replaceChildren(
        new Option("No act", ""),
        ...book.groups.map((group) => new Option(group.title, group.id)),
      );
      element("[data-groups]").textContent = book.groups.length
        ? book.groups
            .map(
              (group) =>
                `${group.title}: ${group.chapterIds.length ? `${group.chapterIds.length} chapters` : "No chapters yet"}`,
            )
            .join("; ")
        : "No acts. Chapters can remain ungrouped.";
      const trash = element("[data-trash]");
      trash.replaceChildren();
      if (!book.trash.length) trash.textContent = "No removed chapters.";
      for (const item of book.trash) {
        const row = document.createElement("li");
        const button = document.createElement("button");
        button.textContent = `Restore ${item.chapter.title}`;
        button.disabled = !editable;
        button.addEventListener("click", () => {
          if (dirty) return;
          if (run({ kind: "restore", id: item.chapter.id }))
            element<HTMLButtonElement>("[data-remove]").focus();
        });
        row.append(button);
        trash.append(row);
      }
    }
    act.value =
      book.groups.find(
        (group) => current && group.chapterIds.includes(current.id),
      )?.id ?? "";
    for (const input of root.querySelectorAll<
      HTMLInputElement | HTMLSelectElement | HTMLButtonElement
    >("input, select, button"))
      input.disabled = !editable;
    const index = chapters.findIndex((chapter) => chapter.id === current?.id);
    element<HTMLButtonElement>("[data-up]").disabled =
      !editable || index <= 0 || dirty;
    element<HTMLButtonElement>("[data-down]").disabled =
      !editable || index === chapters.length - 1 || dirty;
    element<HTMLButtonElement>("[data-remove]").disabled = !editable || dirty;
    act.disabled = !editable || dirty;
  }
  render();
  return {
    render,
    hasUnsafeWork,
    recoveryDraft: () =>
      hasUnsafeWork()
        ? {
            bookId: draftBookId,
            chapterId: draftChapterId,
            title: title.value,
            status: status.value,
            wordTarget: target.value,
            newChapterTitle: newTitle.value,
            newActTitle: newAct.value,
          }
        : undefined,
  };
}
