"use client";

import Link from "next/link";
import { buttonClassName, Icon } from "@ice24/ui";

import { FROM_PARAM, nextPath } from "./deep-links";

/** Only the explicit return link requests focus restoration; filters keep their own query. */
export const RETURN_FOCUS_PARAM = "volverA";
export const rowLinkId = (id: string) => `fila-${id}`;

/**
 * The list as the viewer sees it (search, filters, order, view, page), to carry as a detail's
 * origin. Navigation markers are dropped so returning never piles up parameters.
 */
export function listOrigin(pathname: string, params: URLSearchParams | string): string {
  const query = new URLSearchParams(params);
  query.delete(RETURN_FOCUS_PARAM);
  query.delete(FROM_PARAM);
  return query.size ? `${pathname}?${query}` : pathname;
}

export function withReturnFocus(href: string, linkId: string): string {
  const path = nextPath(href);
  if (!path) return "/plantillas/lista?ejemplo=base";
  const url = new URL(path, "https://ice24.invalid");
  url.searchParams.set(RETURN_FOCUS_PARAM, linkId);
  return `${url.pathname}${url.search}${url.hash}`;
}

const RETURN_POSITION_ITEM = "ice24.return-position";

/**
 * Reading position of a list when one of its row links is followed (the shell listens for it):
 * where that row sat in the viewport, so content above it that folds (mobile filters) does not
 * shift it. Read once by the explicit return to that same row and list, then discarded.
 */
export function rememberListPosition(link: HTMLAnchorElement) {
  if (!link.id) return;
  try {
    const path = `${window.location.pathname}${window.location.search}`;
    const y = link.getBoundingClientRect().top;
    sessionStorage.setItem(RETURN_POSITION_ITEM, JSON.stringify({ linkId: link.id, path, y }));
  } catch {
    // Without storage the return still focuses the row; only the exact position is lost.
  }
}

function takeListPosition(linkId: string, path: string): number | null {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(RETURN_POSITION_ITEM) ?? "null");
    sessionStorage.removeItem(RETURN_POSITION_ITEM);
    if (typeof saved !== "object" || saved === null) return null;
    const { linkId: id, path: from, y } = saved as Record<string, unknown>;
    return id === linkId && from === path && typeof y === "number" ? y : null;
  } catch {
    return null;
  }
}

/** Inside the viewport, clear of the shell's sticky bars. */
function inView(element: HTMLElement) {
  const root = getComputedStyle(document.documentElement);
  const top = Number.parseFloat(root.getPropertyValue("--shell-sticky-start")) || 0;
  const bottom = Number.parseFloat(root.getPropertyValue("--shell-sticky-end")) || 0;
  const rect = element.getBoundingClientRect();
  return rect.top >= top && rect.bottom <= window.innerHeight - bottom;
}

/**
 * The shell alone calls this after the destination has rendered. Consume the marker before
 * focusing so Strict Mode, refreshes and the next ordinary navigation cannot repeat it.
 * Only a real row link inside the destination main is eligible, never an arbitrary selector.
 * At the readiness deadline, fallbackToMain consumes the intent and focuses only the container.
 * Focusing a row does not prove the reading position: the row is put back where it sat in the
 * viewport, and scrolled into view only if it still ends up hidden (UXD-20).
 */
export function resolveReturnFocus(main: HTMLElement, fallbackToMain = false): boolean {
  const url = new URL(window.location.href);
  const linkId = url.searchParams.get(RETURN_FOCUS_PARAM);
  if (!linkId) return false;
  url.searchParams.delete(RETURN_FOCUS_PARAM);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  const saved = takeListPosition(linkId, `${url.pathname}${url.search}`);
  const candidate = document.getElementById(linkId);
  const link =
    candidate instanceof HTMLAnchorElement &&
    candidate.hasAttribute("data-row-link") &&
    main.contains(candidate)
      ? candidate
      : null;
  const target = fallbackToMain
    ? main
    : (link ?? main.querySelector<HTMLHeadingElement>("h1") ?? main);
  if (target !== link) target.tabIndex = -1;
  if (target !== link || saved === null) {
    target.focus();
    return true;
  }
  const place = () =>
    window.scrollBy({ top: link.getBoundingClientRect().top - saved, behavior: "instant" });
  place();
  link.focus({ preventScroll: true });
  // Slow devices keep reflowing the list (cards, folded filters) after the first frames: keep the
  // row anchored while main resizes, for a second at most or until the person takes over.
  const observer = typeof ResizeObserver === "function" ? new ResizeObserver(() => place()) : null;
  observer?.observe(main);
  const release = () => {
    observer?.disconnect();
    for (const type of ["wheel", "touchstart", "keydown", "pointerdown"])
      window.removeEventListener(type, release);
  };
  for (const type of ["wheel", "touchstart", "keydown", "pointerdown"])
    window.addEventListener(type, release, { passive: true });
  window.setTimeout(release, 1000);
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (!link.isConnected) return;
      place();
      if (!inView(link)) link.scrollIntoView({ block: "center", behavior: "instant" });
    }),
  );
  return true;
}

export function ReturnLink({
  href,
  linkId,
  listName,
}: {
  readonly href: string;
  readonly linkId: string;
  readonly listName: string;
}) {
  return (
    <Link
      href={withReturnFocus(href, linkId)}
      scroll={false}
      prefetch={false}
      className={`${buttonClassName({ variant: "tertiary", size: "sm" })} ids-page-header__back`}
    >
      <Icon name="chevron-left" className="ids-button__icon" />
      Volver a {listName}
    </Link>
  );
}
