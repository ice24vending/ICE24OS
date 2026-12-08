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

interface ReturnPosition {
  linkId: string;
  path: string;
  y: number;
  containers?: { key: string; left: number; top: number }[];
}
function returnContainers(link: HTMLAnchorElement) {
  const containers: { key: string; element: HTMLElement }[] = [];
  let tableIndex = 0;
  for (let parent = link.parentElement; parent; parent = parent.parentElement) {
    const key =
      parent.dataset.returnScroll ??
      (parent.classList.contains("ids-table__scroll") ? `table-${tableIndex++}` : undefined);
    if (key) containers.push({ key, element: parent });
  }
  return containers;
}
function storedPositions(): ReturnPosition[] {
  const saved: unknown = JSON.parse(sessionStorage.getItem(RETURN_POSITION_ITEM) ?? "[]");
  return (Array.isArray(saved) ? saved : [saved]).filter(
    (item): item is ReturnPosition =>
      typeof item === "object" &&
      item !== null &&
      typeof item.linkId === "string" &&
      typeof item.path === "string" &&
      typeof item.y === "number" &&
      Number.isFinite(item.y),
  );
}

/**
 * Reading position of a list when one of its row links is followed (the shell listens for it):
 * where that row sat in the viewport, so content above it that folds (mobile filters) does not
 * shift it. Read once by the explicit return to that same row and list, then discarded.
 */
export function rememberListPosition(link: HTMLAnchorElement) {
  if (!link.id) return;
  try {
    const destination = new URL(link.href, window.location.href);
    const origin = nextPath(destination.searchParams.get(FROM_PARAM));
    const canonical = origin ? new URL(origin, window.location.origin) : null;
    // The link may materialize implicit filters/view. Remember that exact return URL.
    const path =
      canonical?.pathname === window.location.pathname
        ? `${canonical.pathname}${canonical.search}`
        : `${window.location.pathname}${window.location.search}`;
    const y = link.getBoundingClientRect().top;
    const containers = returnContainers(link).map(({ key, element }) => ({
      key,
      left: element.scrollLeft,
      top: element.scrollTop,
    }));
    // A ticket may open an order before returning to its list. Keep both reading positions.
    const saved = storedPositions().filter((item) => item.path !== path || item.linkId !== link.id);
    sessionStorage.setItem(
      RETURN_POSITION_ITEM,
      JSON.stringify([...saved.slice(-9), { linkId: link.id, path, y, containers }]),
    );
  } catch {
    // Without storage the return still focuses the row; only the exact position is lost.
  }
}

function takeListPosition(linkId: string, path: string): ReturnPosition | null {
  try {
    const positions = storedPositions();
    const saved = positions.find((item) => item.linkId === linkId && item.path === path);
    const rest = positions.filter((item) => item !== saved);
    if (rest.length) sessionStorage.setItem(RETURN_POSITION_ITEM, JSON.stringify(rest));
    else sessionStorage.removeItem(RETURN_POSITION_ITEM);
    return saved ?? null;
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
  return (
    rect.top >= top &&
    rect.bottom <= window.innerHeight - bottom &&
    rect.left >= 0 &&
    rect.right <= window.innerWidth
  );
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
  const candidate = Array.from(main.querySelectorAll<HTMLAnchorElement>("a[data-row-link]")).find(
    (item) => item.id === linkId,
  );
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
  const place = () => {
    if (Array.isArray(saved.containers)) {
      for (const { key, element: container } of returnContainers(link)) {
        const position = saved.containers.find((item) => item?.key === key);
        if (position && Number.isFinite(position.left) && Number.isFinite(position.top)) {
          container.scrollLeft = position.left;
          container.scrollTop = position.top;
        }
      }
    }
    window.scrollBy({ top: link.getBoundingClientRect().top - saved.y, behavior: "instant" });
  };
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
      if (!inView(link))
        link.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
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
      Volver {listName.startsWith("el ") ? `al ${listName.slice(3)}` : `a ${listName}`}
    </Link>
  );
}
