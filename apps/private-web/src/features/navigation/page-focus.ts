import { consumeReturnFocus, resolveReturnFocus, RETURN_FOCUS_PARAM } from "./return-focus";

/** Bound navigation focus even when a page never finishes rendering its heading/readiness. */
export const PAGE_FOCUS_TIMEOUT_MS = 1000;
/** A pending list may finish later, but never retain the observer beyond this deadline. */
export const RETURN_FOCUS_DEADLINE_MS = 10_000;

/** Next can retain the previous route under a hidden ancestor during navigation. */
function visiblePage(element: HTMLElement): boolean {
  for (let current: HTMLElement | null = element; current; current = current.parentElement) {
    const style = getComputedStyle(current);
    if (
      current.hidden ||
      current.inert ||
      current.getAttribute("aria-hidden") === "true" ||
      style.display === "none" ||
      style.visibility === "hidden" ||
      style.visibility === "collapse"
    )
      return false;
  }
  return true;
}

/** Page contract: main#main-content, optional data-page-ready="false" while hydrating. */
export function focusPageWhenReady(root: HTMLElement): () => void {
  const destination = new URL(window.location.href);
  const returning = destination.searchParams.get(RETURN_FOCUS_PARAM);
  // Lists can normalize other parameters with replaceState while their rows load.
  const samePage = () => window.location.pathname === destination.pathname;
  const hasReturn = () =>
    samePage() && new URLSearchParams(window.location.search).get(RETURN_FOCUS_PARAM) === returning;
  const currentMain = () =>
    Array.from(root.querySelectorAll<HTMLElement>("#main-content")).find(visiblePage);
  const loading = (main: HTMLElement) =>
    main.getAttribute("aria-busy") === "true" || main.dataset.pageReady === "false";
  const focusMain = (main: HTMLElement) => {
    main.tabIndex = -1;
    main.focus();
  };
  const ready = (main: HTMLElement) => !loading(main) && Boolean(main.querySelector("h1"));
  let cancelled = false;
  const focus = (main: HTMLElement, fallback = false) => {
    if (returning && !samePage()) return;
    if (returning && (cancelled || !hasReturn())) {
      if (document.activeElement === document.body) focusMain(main);
      return;
    }
    if (!resolveReturnFocus(main, fallback)) focusMain(main);
  };
  const main = currentMain();
  if (main && ready(main)) {
    focus(main);
    return () => undefined;
  }

  const events = ["keydown", "pointerdown", "wheel", "touchstart"];
  let waitingForRow = false;
  const stop = () => {
    observer.disconnect();
    window.clearTimeout(timeout);
    if (returning) for (const event of events) window.removeEventListener(event, cancel, true);
  };
  const cancel = () => {
    // Early input cancels only the row. Keep the initial focus deadline for an unfocused page.
    if (hasReturn()) consumeReturnFocus();
    cancelled = true;
    if (waitingForRow) stop();
  };
  // Only the explicit return can outlive the initial deadline. Never take focus back from a user.
  const observer = new MutationObserver(() => {
    const target = currentMain();
    if (!target || !ready(target)) return;
    if (
      waitingForRow &&
      document.activeElement !== target &&
      document.activeElement !== document.body
    )
      return cancel();
    stop();
    focus(target);
  });
  observer.observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: [
      "aria-busy",
      "data-page-ready",
      "hidden",
      "style",
      "class",
      "aria-hidden",
      "inert",
    ],
  });
  if (returning)
    for (const event of events)
      window.addEventListener(event, cancel, { capture: true, passive: true });
  let timeout = window.setTimeout(() => {
    const target = currentMain();
    if (target && returning && !cancelled && loading(target) && hasReturn()) {
      waitingForRow = true;
      focusMain(target);
      timeout = window.setTimeout(cancel, RETURN_FOCUS_DEADLINE_MS - PAGE_FOCUS_TIMEOUT_MS);
      return;
    }
    stop();
    if (target) focus(target, true);
  }, PAGE_FOCUS_TIMEOUT_MS);
  return stop;
}
