import type { WritingSession } from "./writing-session";
import { orderedChapters } from "./writing-book";
import type { ChapterCommand } from "./chapter-commands";
import { chapterPosition } from "./chapter-position";
import { mountChapterList } from "./chapter-list-view";

const chapterCount = (count: number) =>
  count === 0 ? "No chapters yet" : `${count} chapter${count === 1 ? "" : "s"}`;

/** Authoring controls use only the session; raw form drafts remain recoverable. */
export function mountChapterOrganizationView(
  root: HTMLElement,
  session: WritingSession,
  ports: {
    scheduleSave(): void;
    canChange(): boolean;
    draftChanged(): void;
    /** Open a chapter as the switcher does, optionally focusing its text. */
    open(chapterId: string, focusText: boolean): void;
    /** Open a chosen chapter once pending work allows; false if refused. */
    choose(chapterId: string): boolean;
  },
) {
  root.innerHTML = `<details><summary>Organize chapters</summary>
    <form data-create><label for="new-chapter-title">New chapter title</label><input id="new-chapter-title" required><button data-main>Create chapter</button></form>
    <form data-group><label for="new-act-title">New act title</label><input id="new-act-title" required><button data-main>Create act</button></form>
    <p data-empty></p><ol aria-label="Manuscript chapter order"></ol><p data-groups></p>
    <form data-edit><label for="chapter-title">Chapter title</label><input id="chapter-title" required>
    <label for="chapter-status">Chapter status</label><select id="chapter-status"><option>Not started</option><option>Drafting</option><option>Revising</option><option>Complete</option></select>
    <label for="chapter-target">Chapter word target (optional)</label><input id="chapter-target" type="number" min="1" step="1"><button data-main>Save chapter details</button><button type="button" data-discard hidden>Discard chapter details</button></form>
    <label for="chapter-act">Chapter act</label><select id="chapter-act"></select>
    <div data-actions><button data-up>Move chapter up</button><button data-down>Move chapter down</button><button data-remove>Remove chapter</button></div>
    <p data-status aria-live="polite"></p><button type="button" data-undo hidden>Undo removal</button>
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
  // Names typed for a chapter or act not yet created are not writing: they
  // never hold the page. Unapplied details of an existing chapter do, unless
  // the title is empty, which cannot be applied and holds no text.
  const hasUnsafeWork = () => dirty && title.value.trim() !== "";
  const message = (text: string) => {
    element("[data-message]").textContent = text;
  };
  /** Refuse chapter actions while details that could not be applied remain. */
  const blockedByDraft = () => {
    if (dirty)
      message(
        "Finish the chapter title, or choose Discard chapter details, before changing chapters.",
      );
    return dirty;
  };
  const undo = element<HTMLButtonElement>("[data-undo]");
  let removedId: string | undefined;
  /** Report a chapter change; only a removal offers Undo. */
  const outcome = (text: string, undoId?: string) => {
    element("[data-status]").textContent = text;
    removedId = undoId;
    undo.hidden = !undoId;
  };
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
      const result = session.changeChapters(command);
      element("[data-message]").textContent = "";
      outcome("");
      ports.scheduleSave();
      return result;
    } catch (error) {
      element("[data-message]").textContent =
        error instanceof Error
          ? error.message
          : "The chapter change failed. Your draft is retained.";
      return undefined;
    }
  };
  /** Create a chapter after the open one and open it, ready for words. */
  const create = (chapterTitle: string) => {
    if (blockedByDraft()) return false;
    const result = run({
      kind: "create",
      title: chapterTitle,
      after: session.hasActiveChapter ? session.activeChapter.id : undefined,
    });
    if (!result) return false;
    if (!hasUnsafeWork()) draftBookId = undefined;
    if (result.createdId) ports.open(result.createdId, true);
    return true;
  };
  element("[data-create]").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!create(newTitle.value)) return;
    newTitle.value = "";
    ports.draftChanged();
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
  const applyDetails = () => {
    if (
      !session.hasActiveChapter ||
      (draftChapterId && draftChapterId !== session.activeChapter.id)
    ) {
      message(
        "These details belong to a different chapter. Download a recovery copy before continuing.",
      );
      return false;
    }
    const chosenStatus = (
      ["Not started", "Drafting", "Revising", "Complete"] as const
    ).find((value) => value === status.value);
    if (!chosenStatus) return false;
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
      draftBookId = undefined;
      ports.draftChanged();
      return true;
    }
    return false;
  };
  element("[data-edit]").addEventListener("submit", (event) => {
    event.preventDefault();
    applyDetails();
  });
  // Leaving a field applies it, so a typed title never holds the page.
  element("[data-edit]").addEventListener("change", () => {
    if (dirty) applyDetails();
  });
  element("[data-discard]").addEventListener("click", () => {
    dirty = false;
    draftChapterId = draftBookId = undefined;
    message("");
    render();
    ports.draftChanged();
    title.focus();
  });
  for (const input of [newTitle, newAct])
    input.addEventListener("input", () => ports.draftChanged());
  act.addEventListener("change", () => {
    if (session.hasActiveChapter)
      run({
        kind: "assign-group",
        id: session.activeChapter.id,
        groupId: act.value || null,
      });
    render();
  });
  const announceMove = (id: string) =>
    outcome(chapterPosition(session.state.book, id) ?? "");
  for (const direction of ["up", "down"] as const)
    element(`[data-${direction}]`).addEventListener("click", () => {
      if (!session.hasActiveChapter || blockedByDraft()) return;
      const id = session.activeChapter.id;
      if (!run({ kind: "move", id, direction })) return;
      announceMove(id);
      // At the top or bottom this button is disabled: keep focus nearby.
      const pressed = element<HTMLButtonElement>(`[data-${direction}]`);
      if (pressed.disabled)
        element<HTMLButtonElement>(
          direction === "up" ? "[data-down]" : "[data-up]",
        ).focus();
    });
  element("[data-remove]").addEventListener("click", () => {
    if (!session.hasActiveChapter || blockedByDraft()) return;
    const { id, title: removed } = session.activeChapter;
    if (!run({ kind: "remove", id })) return;
    // Focus leaves Remove, so a second press can't take another chapter.
    outcome(`“${removed}” moved to trash.`, id);
    undo.focus();
  });
  undo.addEventListener("click", () => {
    const id = removedId;
    if (!id || blockedByDraft()) return;
    if (!run({ kind: "restore", id })) return;
    ports.open(id, false);
    const restored = session.hasActiveChapter
      ? session.activeChapter.title
      : "The chapter";
    outcome(`“${restored}” restored.`);
    element<HTMLButtonElement>("[data-remove]").focus();
  });
  const list = mountChapterList(element<HTMLOListElement>("ol"), {
    open(id) {
      if (ports.choose(id)) return;
      if (!blockedByDraft())
        message(
          "Save or recover pending chapter text and notes before opening another chapter.",
        );
    },
    drop(dragged, target) {
      if (blockedByDraft()) return;
      // One validated command: the chapter takes the target's place and act.
      if (run({ kind: "move-to", id: dragged, targetId: target }))
        announceMove(dragged);
    },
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
    const key = JSON.stringify([book.groups, book.trash, editable]);
    if (structureKey !== key) {
      structureKey = key;
      act.replaceChildren(
        new Option("No act", ""),
        ...book.groups.map((group) => new Option(group.title, group.id)),
      );
      element("[data-groups]").textContent = book.groups.length
        ? book.groups
            .map(
              (group) =>
                `${group.title}: ${chapterCount(group.chapterIds.length)}`,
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
          if (blockedByDraft()) return;
          if (run({ kind: "restore", id: item.chapter.id }))
            element<HTMLButtonElement>("[data-remove]").focus();
        });
        row.append(button);
        trash.append(row);
      }
    }
    list.render(book, current?.id, editable);
    act.value =
      book.groups.find(
        (group) => current && group.chapterIds.includes(current.id),
      )?.id ?? "";
    for (const input of root.querySelectorAll<
      HTMLInputElement | HTMLSelectElement | HTMLButtonElement
    >("input, select, button:not([data-open])"))
      input.disabled = !editable;
    const index = chapters.findIndex((chapter) => chapter.id === current?.id);
    // Controls stay enabled while details are typed: pressing one moves
    // focus out of the field first, which applies the details.
    element<HTMLButtonElement>("[data-up]").disabled = !editable || index <= 0;
    element<HTMLButtonElement>("[data-down]").disabled =
      !editable || index === chapters.length - 1;
    element("[data-discard]").hidden = !dirty;
    element("[data-remove]").textContent = current
      ? `Remove chapter “${current.title}”`
      : "Remove chapter";
    undo.disabled = !editable;
  }
  render();
  return {
    render,
    hasUnsafeWork,
    /** Create a chapter from outside the form; failures show here. */
    create(chapterTitle: string) {
      if (!create(chapterTitle))
        element<HTMLDetailsElement>("details").open = true;
    },
    /** Show the trash and put focus on its first restore button. */
    showTrash() {
      element<HTMLDetailsElement>("details").open = true;
      const first = root.querySelector<HTMLButtonElement>(
        "[data-trash] button",
      );
      first?.focus();
      first?.scrollIntoView({ block: "center" });
    },
    /**
     * Before another chapter opens: apply typed details, or drop an empty
     * title. Returns false, naming the field, when details must stay.
     */
    settle(): boolean {
      if (!dirty || applyDetails()) return true;
      if (hasUnsafeWork()) {
        title.focus();
        return false;
      }
      dirty = false;
      draftChapterId = draftBookId = undefined;
      message("");
      render();
      return true;
    },
    recoveryDraft: () =>
      hasUnsafeWork() || newTitle.value || newAct.value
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
