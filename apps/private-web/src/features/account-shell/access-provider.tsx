"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { LiveRegion, Banner, ReadOnlyBanner as ReadOnlyBar } from "@ice24/ui";
import { readOnlyNotice, writeBlockedText, type AccessMode, type ReadOnlyNotice } from "./access";

interface AccountAccess {
  readonly userId: string | null;
  /** Effective mode of the active account; null when the context could not be read. */
  readonly mode: AccessMode | null;
  readonly notice: ReadOnlyNotice;
  /** False in read-only or suspended accounts. The API enforces it regardless (F5-03). */
  readonly canWrite: boolean;
  /** Text to show next to a write control that is disabled by the access mode. */
  readonly blockedText: string;
  readonly billingOwner: boolean;
  readonly online: boolean;
  /** Call when an API answer reports ACCOUNT_READ_ONLY after the page loaded. */
  readonly markReadOnly: () => void;
  /** Lets a screen that reads its own access (equipment) keep the shell in sync. */
  readonly syncMode: (mode: string) => void;
}

const AccessContext = createContext<AccountAccess | null>(null);

const subscribe = (notify: () => void) => {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
};

/** `navigator.onLine`, assumed online during server rendering. */
export const useOnline = () =>
  useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );

export function AccessProvider({
  userId = null,
  initialMode,
  initialNotice,
  billingOwner,
  children,
}: {
  userId?: string | null;
  initialMode: AccessMode | null;
  initialNotice: ReadOnlyNotice;
  billingOwner: boolean;
  children: ReactNode;
}) {
  const [mode, setMode] = useState(initialMode);
  const online = useOnline();
  const markReadOnly = useCallback(
    () => setMode((current) => (current === "SUSPENDED" ? current : "READ_ONLY")),
    [],
  );
  const syncMode = useCallback((next: string) => {
    if (next === "ACTIVE" || next === "READ_ONLY" || next === "SUSPENDED") setMode(next);
  }, []);
  useEffect(() => {
    // A page restored from the back/forward cache could show another moment's access mode.
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);
  const value = useMemo<AccountAccess>(
    () => ({
      userId,
      mode,
      notice: mode === initialMode ? initialNotice : readOnlyNotice(null, billingOwner),
      canWrite: mode !== "READ_ONLY" && mode !== "SUSPENDED",
      blockedText: writeBlockedText(mode ?? "ACTIVE"),
      billingOwner,
      online,
      markReadOnly,
      syncMode,
    }),
    [userId, mode, initialMode, initialNotice, billingOwner, online, markReadOnly, syncMode],
  );
  return <AccessContext.Provider value={value}>{children}</AccessContext.Provider>;
}

const FALLBACK: AccountAccess = {
  userId: null,
  mode: null,
  notice: readOnlyNotice(null, false),
  canWrite: true,
  blockedText: writeBlockedText("ACTIVE"),
  billingOwner: false,
  online: true,
  markReadOnly: () => undefined,
  syncMode: () => undefined,
};

/** Access of the active account; outside the account shell it never blocks (the API decides). */
export const useAccountAccess = () => useContext(AccessContext) ?? FALLBACK;

/**
 * Global read-only banner (UI/UX 13.7, 25), drawn by the design system's ReadOnlyBanner (F6-04).
 * Its live region is always mounted so a change reported after the page loaded (a late
 * ACCOUNT_READ_ONLY) is announced. Suspension keeps its own alert.
 */
export function ReadOnlyBanner({ consultOnly = false }: { consultOnly?: boolean }) {
  const { mode, notice } = useAccountAccess();
  return (
    <div className="account-banners">
      {/* A role that cannot change anything otherwise just finds no buttons (UXD-28). */}
      {consultOnly && mode === "ACTIVE" && (
        // One line: on a phone a two-paragraph notice pushed every page's title down.
        <Banner tone="info" className="read-only-banner">
          <p>
            <strong>Rol de consulta:</strong> puedes ver la información, pero no crear ni cambiar
            registros.
          </p>
        </Banner>
      )}
      <ReadOnlyBar
        active={mode === "READ_ONLY"}
        reason={notice.reason}
        action={notice.action}
        className="read-only-banner"
      />
      <LiveRegion as="div" role="alert">
        {mode === "SUSPENDED" ? (
          <Banner
            tone="danger"
            title="Acceso suspendido"
            className="read-only-banner read-only-banner--suspended"
          >
            <p>ICE24 suspendió el acceso a esta cuenta. Contacta a ICE24 para revisar el motivo.</p>
          </Banner>
        ) : null}
      </LiveRegion>
    </div>
  );
}

/** Offline banner (UI/UX 13.4, 18.4): online-only services say so instead of failing silently. */
export function OfflineBanner() {
  const { online } = useAccountAccess();
  return (
    <div aria-live="assertive">
      {!online && (
        <Banner tone="offline" title="Sin conexión" titleAs="p" className="offline-banner">
          Se muestran datos locales cuando están disponibles. Reconecta para consultar el servidor y
          enviar cambios pendientes.
        </Banner>
      )}
    </div>
  );
}
