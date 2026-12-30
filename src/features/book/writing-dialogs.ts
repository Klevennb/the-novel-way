import type { EditingWorkspace } from "./editing-workspace";

export interface WritingActions {
  hasUnsafeWork(): boolean;
  recover(): void;
  navigate(href: string): void;
  showError(error: unknown): void;
  /** Return focus to the chapter text. */
  focusEditor(): void;
}

export function mountWritingDialogs(
  root: HTMLElement,
  workspace: EditingWorkspace,
  actions: WritingActions,
) {
  const navigation = document.createElement("dialog");
  navigation.setAttribute("aria-labelledby", "navigation-title");
  navigation.innerHTML = `<h2 id="navigation-title">Keep your writing before leaving</h2><p>Your draft has not been safely committed. Stay here, save it, or download a recovery copy before continuing.</p><p class="dialog-message" aria-live="polite"></p><button data-stay autofocus>Stay here</button><button data-save>Save and continue</button><button data-recover>Download draft and continue</button>`;
  const takeover = document.createElement("dialog");
  takeover.setAttribute("aria-labelledby", "takeover-title");
  takeover.innerHTML = `<h2 id="takeover-title">Take editing control</h2><p>This will make the current owner read-only. Its unsaved draft will remain available there for explicit recovery. The latest owner and revision must still match.</p><p class="dialog-message" aria-live="polite"></p><button data-cancel autofocus>Cancel</button><button data-take>Take control</button>`;
  root.append(navigation, takeover);
  let returnFocus: HTMLElement | undefined;
  let destination = "/";
  let navigationRequest = 0;
  let takingControl = false;
  const restoreFocus = () => {
    if (returnFocus?.isConnected) returnFocus.focus();
  };
  navigation.addEventListener("close", () => {
    ++navigationRequest;
    const save = navigation.querySelector<HTMLButtonElement>("[data-save]");
    if (save) save.disabled = false;
    restoreFocus();
  });
  takeover.addEventListener("close", restoreFocus);
  takeover.addEventListener("cancel", (event) => {
    if (takingControl) event.preventDefault();
  });
  navigation
    .querySelector("[data-stay]")
    ?.addEventListener("click", () => navigation.close());
  takeover
    .querySelector("[data-cancel]")
    ?.addEventListener("click", () => takeover.close());
  navigation.querySelector("[data-recover]")?.addEventListener("click", () => {
    try {
      actions.recover();
      navigation.close();
      actions.navigate(destination);
    } catch (error) {
      actions.showError(error);
    }
  });
  navigation
    .querySelector<HTMLButtonElement>("[data-save]")
    ?.addEventListener("click", async (event) => {
      const button = event.currentTarget;
      if (!(button instanceof HTMLButtonElement)) return;
      button.disabled = true;
      const request = navigationRequest;
      try {
        await workspace.session.flush();
        if (!navigation.open || request !== navigationRequest) return;
        if (!actions.hasUnsafeWork()) {
          navigation.close();
          actions.navigate(destination);
        } else {
          const message = navigation.querySelector(".dialog-message");
          if (message)
            message.textContent =
              "Saving could not finish safely. Stay here or download your draft to continue.";
          navigation.querySelector<HTMLButtonElement>("[data-stay]")?.focus();
        }
      } catch (error) {
        returnFocus = undefined;
        navigation.close();
        actions.showError(error);
      } finally {
        button.disabled = false;
      }
    });
  takeover
    .querySelector<HTMLButtonElement>("[data-take]")
    ?.addEventListener("click", async (event) => {
      const button = event.currentTarget;
      if (!(button instanceof HTMLButtonElement)) return;
      button.disabled = true;
      takingControl = true;
      const cancel = takeover.querySelector<HTMLButtonElement>("[data-cancel]");
      if (cancel) cancel.disabled = true;
      try {
        await workspace.takeControl();
        if (workspace.session.state.access === "editable") {
          takeover.close();
          actions.focusEditor();
        } else {
          const message = takeover.querySelector(".dialog-message");
          if (message)
            message.textContent =
              workspace.session.state.error ??
              "Recover your draft before taking control.";
        }
      } catch (error) {
        returnFocus = undefined;
        takeover.close();
        actions.showError(error);
      } finally {
        takingControl = false;
        if (cancel) cancel.disabled = false;
        button.disabled = false;
      }
    });
  return {
    navigationOpen: () => navigation.open || takeover.open,
    async navigate(trigger: HTMLAnchorElement) {
      const request = ++navigationRequest;
      const { href, pathname } = trigger;
      const { session } = workspace;
      if (
        pathname === "/" &&
        (session.status === "unsaved" || session.status === "saving")
      ) {
        await session.flush();
        // A later navigation or Stay choice supersedes this request.
        if (request !== navigationRequest || !trigger.isConnected) return;
      }
      if (!actions.hasUnsafeWork()) {
        // Leaving for the bookshelf hands editing control back, so the
        // novel can be moved to Trash there. Unload release is best effort.
        if (pathname === "/") {
          await workspace.release();
          if (request !== navigationRequest || !trigger.isConnected) return;
        }
        actions.navigate(href);
        return;
      }
      destination = href;
      returnFocus = trigger;
      navigation.showModal();
      navigation.querySelector<HTMLButtonElement>("[data-stay]")?.focus();
    },
    takeover(trigger: HTMLElement) {
      ++navigationRequest;
      returnFocus = trigger;
      takeover.showModal();
      takeover.querySelector<HTMLButtonElement>("[data-cancel]")?.focus();
    },
  };
}
