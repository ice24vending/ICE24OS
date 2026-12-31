"use client";
import { MenuDestinations } from "./section-tabs";
import { Breadcrumbs, Icon, NavItem, PageWidth } from "@ice24/ui";
import { usePathname, useSearchParams } from "next/navigation";
import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import { ContextSelector, FocusLostBanner } from "../context/context-selector";
import type { ContextSelectorData } from "../context/model";
import { useAccountAccess } from "../account-shell/access-provider";
import {
  PRESENTATION_KEY,
  readOfflinePresentation,
  type OfflinePresentation,
} from "./offline-presentation";
import { NavigationHelp, type HelpTips } from "./navigation-help";
import { NotificationBell, useNotificationSummary } from "../notifications/bell";
import { focusPageWhenReady } from "./page-focus";
import { rememberListPosition, RETURN_FOCUS_PARAM } from "./return-focus";
import {
  breadcrumbsFor,
  bottomDestinations,
  currentDestination,
  destinationOf,
  linkLabel,
  sectionOf,
  groupsOf,
  type NavDestination,
} from "./destinations";

export interface PrivateShellProps {
  /** Authorized destinations, already filtered by the server (F6-07). */
  readonly destinations: readonly NavDestination[];
  readonly tips: HelpTips;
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
  const content = (
    <span role="img" aria-label="ICE24 OS" className="shell-logo">
      <Image src="/ice24-logo.png" alt="" width={420} height={160} unoptimized loading="eager" />
      <span aria-hidden="true">OS</span>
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

function PrivateShellView({
  destinations,
  tips,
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
  const current = currentDestination(pathname, useSearchParams(), destinations);
  const shortcuts = bottomDestinations(destinations);
  const shortcut = destinationOf(pathname, shortcuts);
  const crumbs = breadcrumbsFor(pathname, destinations);

  const collapsed = useSyncExternalStore(subscribeCollapsed, readCollapsed, () => false);
  const topbar = useRef<HTMLElement>(null);
  const bottomBar = useRef<HTMLElement>(null);
  const sidebar = useRef<HTMLElement>(null);

  // Reveal the active child on short screens without moving the page or taking keyboard focus.
  function revealCurrent(nav: HTMLElement | null) {
    const link = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !link) return;
    const frame = nav.getBoundingClientRect();
    const target = link.getBoundingClientRect();
    if (target.bottom > frame.bottom) nav.scrollTop += target.bottom - frame.bottom;
    if (target.top < frame.top) nav.scrollTop += target.top - frame.top;
  }
  function openDrawer() {
    drawer.current?.showModal();
    revealCurrent(drawer.current?.querySelector("nav") ?? null);
  }
  useEffect(() => {
    const reveal = () => revealCurrent(sidebar.current);
    reveal();
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(reveal);
    if (sidebar.current) observer?.observe(sidebar.current);
    return () => observer?.disconnect();
  }, [current, collapsed]);

  // Sticky bars change height with width, zoom and long names; scrolled-to targets (Ir al
  // contenido, focused controls) clear their measured size instead of a fixed offset (UXD-15).
  useEffect(() => {
    const root = document.documentElement;
    // Same breakpoint as navigation.css: on short viewports the header scrolls away.
    const short = window.matchMedia("(height < 30rem)");
    const update = () => {
      const top = topbar.current;
      if (top) root.style.setProperty("--shell-topbar-height", getComputedStyle(top).height);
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
      root.style.removeProperty("--shell-topbar-height");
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
      if (target.closest(".shell-help, .shell-guide, .shell-sidebar, .shell-drawer")) return;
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

  const summary = useNotificationSummary(contextId);
  const home = destinations[0]?.href ?? "/access/context";
  const menu = (variant: "sidebar" | "drawer") =>
    menuAvailable ? (
      <ul className="shell-menu" key={current?.key}>
        {groupsOf(destinations).map(([section, items]) => {
          const compact = variant === "sidebar" && collapsed;
          return (
            <li key={section}>
              {!compact && <p className="shell-menu__group">{section}</p>}
              <ul aria-label={section}>
                {items.map((item) => {
                  const label =
                    item.key === "branches" || item.key === "machines"
                      ? item.label
                      : linkLabel(item);
                  const badge = item.key === "notifications" ? summary?.badge : undefined;
                  return (
                    <li key={item.key}>
                      <NavItem
                        href={item.href}
                        label={label}
                        icon={item.icon}
                        current={item === current}
                        collapsed={compact}
                        title={compact ? label : undefined}
                        badge={badge}
                        badgeLabel={
                          badge
                            ? badge === 1
                              ? "1 aviso relevante"
                              : badge + " avisos relevantes"
                            : undefined
                        }
                      />
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ul>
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
          onClick={openDrawer}
        >
          <Icon name="menu" />
        </button>
        <Wordmark className="shell-wordmark shell-topbar__wordmark" href={home} />
        <ContextSelector data={selector} csrfToken={csrfToken} />
        <div className="shell-topbar__actions">
          {current && (
            <NavigationHelp key={current.key} destination={current} tip={tips[current.key]} />
          )}
          <NotificationBell summary={summary} />
          <a
            className="shell-user"
            href="/profile"
            aria-current={pathname === "/profile" ? "page" : undefined}
          >
            <Avatar name={userName} />
            <span className="shell-user__name">{userName ?? "Mi perfil"}</span>
            {userName && <span className="ids-visually-hidden">, Mi perfil</span>}
          </a>
        </div>
      </header>

      <aside id="shell-sidebar" className="shell-sidebar">
        <div className="shell-sidebar__inner">
          <Wordmark className="shell-wordmark shell-sidebar__brand" href={home} />
          <nav ref={sidebar} aria-label="Navegación principal" className="shell-sidebar__nav">
            {menu("sidebar")}
          </nav>
          <div className="shell-foot">
            <button
              type="button"
              aria-label={collapsed ? "Expandir menú" : "Contraer menú"}
              aria-expanded={!collapsed}
              aria-controls="shell-sidebar"
              onClick={toggleSidebar}
            >
              <Icon name={collapsed ? "chevron-right" : "chevron-left"} size={16} />
              {!collapsed && "Contraer menú"}
            </button>
            <a href="/profile" aria-current={pathname === "/profile" ? "page" : undefined}>
              <Avatar name={userName} />
              <span className={collapsed ? "ids-visually-hidden" : "shell-foot__name"}>
                <span className="ids-visually-hidden">Mi perfil </span>
                {userName ?? "Perfil"}
                <small>{selector.current?.roles}</small>
              </span>
            </a>
          </div>
        </div>
      </aside>

      <dialog
        ref={drawer}
        className="shell-drawer"
        aria-label="Menú"
        // A click on the backdrop lands on the <dialog> itself.
        onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
      >
        <div className="shell-drawer__header">
          <Wordmark className="shell-wordmark" />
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
        {pathname !== "/summary" && sectionOf(pathname) && crumbs.length <= 1 && (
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
        <MenuDestinations.Provider value={menuAvailable ? destinations : []}>
          {children}
        </MenuDestinations.Provider>
      </div>

      <nav ref={bottomBar} aria-label="Navegación inferior" className="shell-bottom">
        <ul>
          {shortcuts.map((destination) => (
            <li key={destination.key}>
              <NavItem
                variant="bottom"
                href={destination.href}
                label={destination.label}
                icon={destination.icon}
                current={destination === shortcut}
              />
            </li>
          ))}
          <li>
            <button
              type="button"
              className="ids-nav-item ids-nav-item--bottom shell-bottom__more"
              aria-haspopup="dialog"
              aria-current={current && !shortcut ? "location" : undefined}
              onClick={openDrawer}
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
