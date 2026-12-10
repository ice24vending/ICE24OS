"use client";
import { Breadcrumbs, Icon, NavItem, PageWidth } from "@ice24/ui";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import { ContextSelector, FocusLostBanner } from "../context/context-selector";
import type { ContextSelectorData } from "../context/model";
import { useAccountAccess } from "../account-shell/access-provider";
import {
  PRESENTATION_KEY,
  readOfflinePresentation,
  type OfflinePresentation,
} from "./offline-presentation";
import { NotificationBell } from "../notifications/bell";
import { focusPageWhenReady } from "./page-focus";
import { rememberListPosition, RETURN_FOCUS_PARAM } from "./return-focus";
import {
  breadcrumbsFor,
  bottomDestinations,
  destinationOf,
  sectionOf,
  groupsOf,
  type NavDestination,
} from "./destinations";

export interface PrivateShellProps {
  /** Authorized destinations, already filtered by the server (F6-07). */
  readonly destinations: readonly NavDestination[];
  /** False when the API could not say what the context may open: the menu explains it. */
  readonly menuAvailable: boolean;
  readonly userName: string | null;
  readonly contextId: string;
  /** Account, role, branch and machine of the topbar selector (F6-08). */
  readonly selector: ContextSelectorData;
  readonly csrfToken: string;
  readonly children: ReactNode;
}

/** Up to two initials for the avatar; null falls back to the user icon. */
const initialsOf = (name: string | null) =>
  name
    ?.split(/\s+/u)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("") || null;

function Avatar({ name }: { readonly name: string | null }) {
  const initials = initialsOf(name);
  return (
    <span className="shell-avatar" aria-hidden="true">
      {initials ?? <Icon name="user" />}
    </span>
  );
}

function Wordmark({ href, className }: { readonly href?: string; readonly className: string }) {
  // One inline box: a flex parent (sidebar brand) would drop the space before «OS».
  const content = (
    <span>
      ICE24 <span className="shell-wordmark__suffix">OS</span>
    </span>
  );
  return href ? (
    <a className={className} href={href}>
      {content}
    </a>
  ) : (
    <span className={className}>{content}</span>
  );
}

// Per-viewer sidebar preference. Kept in memory too: storage may be blocked (private mode).
const COLLAPSED_KEY = "ice24.shell.sidebar-collapsed";
const collapsedListeners = new Set<() => void>();
let collapsedPreference: boolean | null = null;

function readCollapsed() {
  if (collapsedPreference === null) {
    try {
      collapsedPreference = localStorage.getItem(COLLAPSED_KEY) === "1";
    } catch {
      collapsedPreference = false;
    }
  }
  return collapsedPreference;
}

function subscribeCollapsed(listener: () => void) {
  collapsedListeners.add(listener);
  return () => void collapsedListeners.delete(listener);
}

function toggleSidebar() {
  collapsedPreference = !readCollapsed();
  try {
    localStorage.setItem(COLLAPSED_KEY, collapsedPreference ? "1" : "0");
  } catch {
    // The in-memory value still applies for this page.
  }
  collapsedListeners.forEach((listener) => listener());
}

/**
 * Private shell (F6-06, UI_UX §10–11): full-height desktop sidebar with the wordmark and sections
 * (approved reference, ADR-025), collapsed to 72 px from the topbar menu button; the user lives
 * only in the topbar and opens «Mi perfil». Tablet and mobile open the same menu as a modal drawer
 * (native <dialog>: focus trap, Escape, focus returns to the trigger); mobile adds the bottom bar
 * with at most five items.
 */
function PrivateShellView({
  destinations,
  menuAvailable,
  userName,
  contextId,
  selector,
  csrfToken,
  children,
}: PrivateShellProps) {
  const pathname = usePathname();
  const drawer = useRef<HTMLDialogElement>(null);
  const shownPath = useRef(pathname);
  const current = destinationOf(pathname, destinations);
  const crumbs = breadcrumbsFor(pathname, destinations);

  const collapsed = useSyncExternalStore(subscribeCollapsed, readCollapsed, () => false);
  const topbar = useRef<HTMLElement>(null);
  const bottomBar = useRef<HTMLElement>(null);

  // Sticky bars change height with width, zoom and long names; scrolled-to targets (Ir al
  // contenido, focused controls) clear their measured size instead of a fixed offset (UXD-15).
  useEffect(() => {
    const root = document.documentElement;
    // Same breakpoint as navigation.css: on short viewports the header scrolls away.
    const short = window.matchMedia("(height < 30rem)");
    const update = () => {
      const top = topbar.current;
      const start =
        top && !short.matches
          ? top.getBoundingClientRect().height + (Number.parseFloat(getComputedStyle(top).top) || 0)
          : 0;
      root.style.setProperty("--shell-sticky-start", `${start}px`);
      root.style.setProperty(
        "--shell-sticky-end",
        `${bottomBar.current?.getBoundingClientRect().height ?? 0}px`,
      );
    };
    update();
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(update);
    [topbar.current, bottomBar.current].forEach((bar) => bar && observer?.observe(bar));
    // The header turns static by viewport height, which does not resize the header itself.
    short.addEventListener("change", update);
    return () => {
      observer?.disconnect();
      short.removeEventListener("change", update);
      root.style.removeProperty("--shell-sticky-start");
      root.style.removeProperty("--shell-sticky-end");
    };
  }, []);

  // Chrome leaves a partly visible control where it is on focus, even with its center under a
  // fixed bar (WCAG 2.4.11). Keyboard focus only: moving a clicked link would cancel the click.
  useEffect(() => {
    const reveal = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement) || !target.matches(":focus-visible")) return;
      const root = getComputedStyle(document.documentElement);
      const box = target.getBoundingClientRect();
      const start = Number.parseFloat(root.getPropertyValue("--shell-sticky-start")) || 0;
      const end =
        innerHeight - (Number.parseFloat(root.getPropertyValue("--shell-sticky-end")) || 0);
      if (box.height < end - start && (box.top < start || box.bottom > end))
        target.scrollIntoView({ block: "nearest" });
    };
    document.addEventListener("focusin", reveal);
    return () => document.removeEventListener("focusin", reveal);
  }, []);

  // Following a row link remembers where the list was read, for its explicit return (UXD-20).
  useEffect(() => {
    const remember = (event: MouseEvent) => {
      const link = event.target instanceof Element && event.target.closest("a[data-row-link]");
      if (link instanceof HTMLAnchorElement) rememberListPosition(link);
    };
    document.addEventListener("click", remember, true);
    return () => document.removeEventListener("click", remember, true);
  }, []);

  // The shell owns navigation focus. An explicit return wins over the usual main target.
  // No live region here: Next already announces the destination once through its announcer.
  useEffect(() => {
    const changed = shownPath.current !== pathname;
    const returning = new URLSearchParams(window.location.search).has(RETURN_FOCUS_PARAM);
    if (!changed && !returning) return;
    shownPath.current = pathname;
    drawer.current?.close();
    return focusPageWhenReady(
      document.querySelector<HTMLElement>(".shell-content") ?? document.body,
    );
  }, [pathname]);

  const home = destinations[0]?.href ?? "/access/context";
  const menu = (variant: "sidebar" | "drawer") =>
    menuAvailable ? (
      <div className="shell-menu">
        {groupsOf(destinations).map(([group, items], index) => {
          const id = `shell-${variant}-group-${index}`;
          return (
            <div key={group} className="shell-menu__section">
              <p
                id={id}
                className={
                  variant === "sidebar" && collapsed ? "ids-visually-hidden" : "shell-menu__group"
                }
              >
                {group}
              </p>
              <ul aria-labelledby={id}>
                {items.map((destination) => (
                  <li key={destination.key}>
                    <NavItem
                      href={destination.href}
                      label={destination.label}
                      icon={destination.icon}
                      current={destination === current}
                      collapsed={variant === "sidebar" && collapsed}
                      title={variant === "sidebar" && collapsed ? destination.label : undefined}
                    />
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    ) : (
      <p className="shell-menu__unavailable" role="status">
        No fue posible cargar tu menú. Recarga la página; cada pantalla sigue validando tu permiso.
      </p>
    );

  return (
    <div className="shell" data-collapsed={collapsed || undefined}>
      <header ref={topbar} className="shell-topbar">
        <button
          type="button"
          className="shell-icon-button shell-topbar__menu"
          aria-label="Abrir menú"
          aria-haspopup="dialog"
          onClick={() => drawer.current?.showModal()}
        >
          <Icon name="menu" />
        </button>
        {/* Desktop: the same corner collapses the persistent sidebar instead of opening the drawer. */}
        <button
          type="button"
          className="shell-icon-button shell-topbar__collapse"
          aria-label={collapsed ? "Expandir menú" : "Contraer menú"}
          aria-expanded={!collapsed}
          aria-controls="shell-sidebar"
          onClick={toggleSidebar}
        >
          <Icon name="menu" />
        </button>
        <Wordmark className="shell-wordmark shell-topbar__wordmark" href={home} />
        <ContextSelector data={selector} csrfToken={csrfToken} />
        <div className="shell-topbar__actions">
          <NotificationBell contextId={contextId} />
          <a className="shell-user" href="/profile">
            <Avatar name={userName} />
            <span className="shell-user__name">{userName ?? "Mi perfil"}</span>
            {userName && <span className="ids-visually-hidden">, Mi perfil</span>}
            <Icon name="chevron-right" size={16} className="shell-user__chevron" />
          </a>
        </div>
      </header>

      <aside id="shell-sidebar" className="shell-sidebar ids-inverse">
        <div className="shell-sidebar__inner">
          <Wordmark className="shell-wordmark shell-sidebar__brand" href={home} />
          <nav aria-label="Navegación principal" className="shell-sidebar__nav">
            {menu("sidebar")}
          </nav>
        </div>
      </aside>

      <dialog
        ref={drawer}
        className="shell-drawer ids-inverse"
        aria-label="Menú"
        // A click on the backdrop lands on the <dialog> itself.
        onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
      >
        <div className="shell-drawer__header">
          <Wordmark className="shell-wordmark shell-wordmark--inverse" />
          <button
            type="button"
            className="shell-icon-button"
            aria-label="Cerrar menú"
            onClick={() => drawer.current?.close()}
          >
            <Icon name="close" />
          </button>
        </div>
        <nav aria-label="Navegación principal">{menu("drawer")}</nav>
      </dialog>

      <div className="shell-content">
        {/* Breadcrumbs already name the place: no section label above them (UXD rule 5.2). */}
        {sectionOf(pathname) && crumbs.length <= 1 && (
          <PageWidth as="p" className="shell-section">
            {sectionOf(pathname)}
          </PageWidth>
        )}
        {crumbs.length > 1 && (
          <Breadcrumbs
            items={crumbs}
            className="shell-breadcrumbs ids-page-width ids-page-width--full"
          />
        )}
        {selector.focusLost && <FocusLostBanner csrfToken={csrfToken} />}
        {children}
      </div>

      <nav ref={bottomBar} aria-label="Navegación inferior" className="shell-bottom">
        <ul>
          {bottomDestinations(destinations).map((destination) => (
            <li key={destination.key}>
              <NavItem
                variant="bottom"
                href={destination.href}
                label={destination.label}
                icon={destination.icon}
                current={destination === current}
              />
            </li>
          ))}
          <li>
            <button
              type="button"
              className="ids-nav-item ids-nav-item--bottom shell-bottom__more"
              aria-haspopup="dialog"
              onClick={() => drawer.current?.showModal()}
            >
              <Icon name="menu" size={24} className="ids-nav-item__icon" />
              <span className="ids-nav-item__label">Más</span>
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}

export function PrivateShell(props: PrivateShellProps) {
  const access = useAccountAccess();
  const [saved, setSaved] = useState<OfflinePresentation>();
  useEffect(() => {
    if (
      access.online &&
      props.menuAvailable &&
      props.userName &&
      props.selector.current &&
      access.userId
    ) {
      const value: OfflinePresentation = {
        userName: props.userName,
        destinations: props.destinations,
        contextId: props.contextId,
        current: props.selector.current,
        accountId: props.selector.current.accountId,
        userId: access.userId,
      };
      try {
        sessionStorage.setItem(PRESENTATION_KEY, JSON.stringify(value));
      } catch {
        /* No persistent fallback. */
      }
    }
    const refresh = () => setSaved(readOfflinePresentation());
    refresh();
    window.addEventListener("offline", refresh);
    return () => window.removeEventListener("offline", refresh);
  }, [
    access.online,
    access.userId,
    props.menuAvailable,
    props.userName,
    props.destinations,
    props.contextId,
    props.selector,
  ]);
  const cached = !access.online && saved?.contextId === props.contextId ? saved : undefined;
  return (
    <PrivateShellView
      {...props}
      {...(cached
        ? {
            userName: cached.userName,
            destinations: cached.destinations,
            menuAvailable: true,
            selector: { ...props.selector, current: cached.current },
          }
        : {})}
    />
  );
}
