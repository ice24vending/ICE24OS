"use client";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
} from "react";
import {
  Button,
  ButtonLink,
  Icon,
  LiveRegion,
  PageHeader,
  PageWidth,
  Panel,
  Select,
  StatusTag,
  Table,
  ViewSwitcher,
  buttonClassName,
  type StatusTone,
} from "@ice24/ui";
import {
  notificationPageSchema,
  notificationResourceTypeSchema,
  notificationSchema,
  notificationSummarySchema,
  type Notification,
  type NotificationAction,
  type NotificationPage,
  type NotificationStatus,
  type NotificationSummary,
} from "@ice24/contracts";
import { ALERT_PRIORITIES, ALERT_STATUSES, CriticalAlert } from "@ice24/ui";
import { formatOperationalDate, formatElapsed } from "../shared/operational-time";
import { notificationTypeLabel } from "./notification-labels";
import { emailDeliveryText } from "./email-status";
import {
  apiQuery,
  DEFAULT_PRESENTATION,
  FILTERS,
  PINNED_FILTER,
  SORTS,
  detailHref,
  filterHref,
  filterOf,
  type FilterId,
  type Presentation,
  type SortId,
} from "./filters";
import { MetricLinks } from "../navigation/metric-links";
import { rowLinkId } from "../navigation/return-focus";
import { focusPanelRow } from "../navigation/return-focus-panel";
import { useAccountAccess } from "../account-shell/access-provider";
import {
  request,
  toFailure,
  type Failure,
  type FailureKind,
} from "../../components/system-state/failure";
import { ServiceState } from "../../components/system-state/service-state";

/** Status names of the CriticalAlert card (F6-04), reused in the confirmation message. */
const statusLabel = (status: NotificationStatus) => ALERT_STATUSES[status].label;
/** Bell and counters refresh on this interval and whenever the tab becomes visible. */
export const SUMMARY_REFRESH_MS = 30_000;

/** The alert's own source is the resource its attention and resolution link to. */
const linkable = (notification: Notification) => {
  const resource = notification.relatedResource;
  const type = notificationResourceTypeSchema.safeParse(resource?.type);
  return resource && type.success ? { type: type.data, id: resource.id } : null;
};

const channelLabels: Record<string, string> = {
  in_app: "Avisos en ICE24 OS",
  browser_push: "Navegador",
  email: "Correo",
};
export const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

/** Failure of a transition, kept with the alert it belongs to so the card can explain it. */
interface ActionFailure {
  readonly failure: Failure;
  readonly notificationId: string;
  readonly action: NotificationAction;
}
/** Conflicts and plain errors are recoverable inside the card; the rest are page states. */
const inCard = (failure: Failure) => failure.kind === "conflict" || failure.kind === "error";

export function AlertCard({
  notification,
  busy,
  pending,
  online,
  failure,
  onAction,
  onOpen,
  onRefresh,
  open,
  detailLink,
  as = "li",
  titleAs = "h3",
  timeZone,
  now,
}: {
  notification: Notification;
  busy: boolean;
  pending: NotificationAction | null;
  online: boolean;
  failure: ActionFailure | null;
  onAction: (notification: Notification, action: NotificationAction) => void;
  /** Detail toggle inside the card (Resumen); omitted when the detail has its own route. */
  onOpen?: ((notification: Notification) => void) | undefined;
  onRefresh: () => void;
  open: boolean;
  /** «Ver detalle» as a link to `/notifications/[id]` (UXD-05). */
  detailLink?:
    | {
        href: string;
        id?: string | undefined;
        onOpen?: (event: MouseEvent<HTMLAnchorElement>) => void;
      }
    | undefined;
  as?: "li" | "article" | "div";
  titleAs?: "h2" | "h3" | "h4";
  timeZone: string | null;
  now: number;
}) {
  const resource = linkable(notification);
  const transition = (action: NotificationAction) => () => onAction(notification, action);
  // "read" (sent when opening the detail) has no button; while it runs every action waits, so
  // no transition leaves with the version from before the read.
  const own = pending === "read" ? null : pending;
  return (
    <CriticalAlert
      as={as}
      titleAs={titleAs}
      className="alert-card"
      title={notification.title}
      message={<p>{notification.message}</p>}
      priority={notification.priority}
      status={notification.status}
      pinned={notification.pinned}
      version={notification.audit.version}
      elapsed={formatElapsed(notification.occurredAt, now)}
      occurredAt={notification.occurredAt}
      onAcknowledge={transition("acknowledge")}
      // Attention and resolution link the alert's own source (F5-11); without one, no button.
      onAttend={resource ? transition("start-attention") : undefined}
      onResolve={resource ? transition("resolve") : undefined}
      resolveBlockedReason={
        notification.conditionOpen
          ? "Se podrá resolver cuando la causa esté cerrada (por ejemplo, el pago regularizado)."
          : undefined
      }
      pending={own}
      actionsDisabledReason={
        !online
          ? "Necesitas conexión para actualizar el aviso."
          : busy && own === null
            ? "Espera a que termine la acción en curso."
            : undefined
      }
      feedback={
        failure && {
          kind: failure.failure.kind === "conflict" ? "conflict" : "error",
          message: failure.failure.message,
        }
      }
      onRefresh={onRefresh}
      // Same version, same idempotency key: a retry after an ambiguous error never duplicates.
      onRetryFeedback={failure ? () => onAction(notification, failure.action) : undefined}
      detailOpen={open}
      onToggleDetail={onOpen && (() => onOpen(notification))}
      detailHref={detailLink?.href}
      detailLinkId={detailLink?.id}
      onOpenDetail={detailLink?.onOpen}
      action={notification.action}
      detail={
        <dl className="alert-detail">
          {Object.entries({
            Tipo: notificationTypeLabel(notification.type),
            "Zona horaria": timeZone ?? "No disponible",
            ...Object.fromEntries(
              Object.entries({
                Ocurrió: notification.occurredAt,
                Leída: notification.readAt,
                Enterado: notification.acknowledgedAt,
                "En atención": notification.inProgressAt,
                Resuelta: notification.resolvedAt,
              }).map(([label, value]) => [
                label,
                value ? (
                  <time dateTime={value}>{formatOperationalDate(value, timeZone)}</time>
                ) : (
                  "—"
                ),
              ]),
            ),
            "Máquina o sucursal": placeLabel(notification),
            Canales:
              notification.sentChannels.map((channel) => channelLabels[channel]).join(", ") || "—",
            "Condición vinculada": notification.conditionOpen ? "Abierta" : "Cerrada",
            ...(notification.emailDelivery
              ? { Correo: emailDeliveryText(notification.emailDelivery) }
              : {}),
          }).map(([key, value]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      }
    />
  );
}

const placeLabel = (notification: Notification) => notification.place ?? "Toda la cuenta";

/**
 * Transitions of an alert (read, acknowledge, attention, resolve) shared by the center and the
 * account summary: same version, idempotency key and conflict handling everywhere.
 */
export function useAlertActions({
  contextId,
  csrfToken,
  refresh,
  onStart,
  onConfirmed,
  onDone,
}: {
  contextId: string;
  csrfToken: string;
  /** Reloads the lists that show the alert; awaited before confirming. */
  refresh: () => Promise<void>;
  onStart?: () => void;
  /** Apply the confirmed state even when a subsequent list reload fails. */
  onConfirmed?: (updated: Notification) => void;
  onDone?: (updated: Notification, action: NotificationAction) => void;
}) {
  const [actionFailure, setActionFailure] = useState<ActionFailure | null>(null),
    [pending, setPending] = useState<{ id: string; action: NotificationAction } | null>(null),
    [busy, setBusy] = useState(false);
  // One key per notification and action: an ambiguous network failure retries with the same key.
  const keys = useRef<Record<string, string>>({});
  const inFlight = useRef(false);
  async function act(notification: Notification, action: NotificationAction) {
    if (inFlight.current) return null;
    inFlight.current = true;
    setBusy(true);
    setPending({ id: notification.id, action });
    onStart?.();
    setActionFailure(null);
    try {
      const body = new FormData();
      body.set("csrfToken", csrfToken);
      // Same key and version on an ambiguous retry: the API replays instead of conflicting.
      const slot = `${notification.id}:${action}:${notification.audit.version}`;
      body.set("key", (keys.current[slot] ??= crypto.randomUUID()));
      body.set("version", String(notification.audit.version));
      const resource = linkable(notification);
      if (resource && (action === "start-attention" || action === "resolve")) {
        body.set("resourceType", resource.type);
        body.set("resourceId", resource.id);
      }
      const response = await request(
        `/api/notifications/${notification.id}/${action}`,
        { method: "POST", body, headers: { "x-ice24-workspace-context": contextId } },
        "No fue posible actualizar el aviso.",
      );
      const updated = notificationSchema.parse(await response.json());
      onConfirmed?.(updated);
      // The server confirmed the transition; refresh collections before announcing it.
      await refresh();
      if (action !== "read") onDone?.(updated, action);
      return updated;
    } catch (cause) {
      const classified = toFailure(cause, "No fue posible actualizar el aviso.");
      // The read is implicit (opening the alert): a rejection is not the person's to fix. It is
      // still sent in read-only accounts: the API allows alert attention there (F5-11, F5-15).
      if (action !== "read")
        setActionFailure({ failure: classified, notificationId: notification.id, action });
      // A version conflict means someone else changed it: show the current state, never retry.
      if (classified.kind === "conflict") await refresh();
      return null;
    } finally {
      inFlight.current = false;
      setBusy(false);
      setPending(null);
    }
  }
  return { act, pending, busy, setBusy, actionFailure, setActionFailure };
}

/** The detail opens beside the list from 1280 px; below, «Ver detalle» follows its route. */
const WIDE = "(min-width: 80rem)";
const subscribeWide = (notify: () => void) => {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};
const useWide = () =>
  useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
const noHydrationChanges = () => () => undefined;
/** False while server rendering and hydrating, true once controls can take focus. */
export const useHydrated = () =>
  useSyncExternalStore(
    noHydrationChanges,
    () => true,
    () => false,
  );
const PANEL_ID = "alert-panel";
const focusPanelHeading = () =>
  (
    document.querySelector<HTMLElement>(`#${PANEL_ID} .ids-panel__title`) ??
    document.getElementById("all-heading")
  )?.focus();
/** True when the element that had focus left the page (its button disappeared). */
const focusLost = () => {
  const active = document.activeElement;
  return !active || active === document.body || !active.isConnected;
};
const matchesFilter = (notification: Notification, filter: FilterId) => {
  switch (filter) {
    case "criticas":
      return notification.priority === "critical";
    case "criticas-sin-enterado":
      return notification.pinned;
    case "urgentes-sin-enterado":
      return (
        ["high", "critical"].includes(notification.priority) &&
        (notification.status === "unread" || notification.status === "read")
      );
    case "no-enteradas":
      return notification.status === "unread" || notification.status === "read";
    case "en-atencion":
      return notification.status === "in_progress";
    case "resueltas":
      return notification.status === "resolved";
    default:
      return true;
  }
};

/** Reading (seen by the person) and attention (work on its cause) are different questions. */
const readingLabel = (notification: Notification) =>
  notification.acknowledgedAt
    ? "Enterado"
    : notification.status === "unread"
      ? "No leído"
      : "Leído, sin enterado";
const ATTENTION: Partial<Record<NotificationStatus, { label: string; tone: StatusTone }>> = {
  in_progress: { label: "En atención", tone: "warning" },
  resolved: { label: "Resuelto", tone: "success" },
};
const attentionOf = (notification: Notification) =>
  ATTENTION[notification.status] ?? { label: "Sin iniciar", tone: "nodata" as const };

function Reading({ row }: { row: Notification }) {
  return (
    <StatusTag
      family="status"
      className="alert-row-status"
      dimension="Lectura"
      tone={row.acknowledgedAt ? "success" : row.status === "unread" ? "info" : "warning"}
    >
      {readingLabel(row)}
    </StatusTag>
  );
}
function Attention({ row }: { row: Notification }) {
  const attention = attentionOf(row);
  return (
    <StatusTag
      family="status"
      className="alert-attention"
      dimension="Atención"
      tone={attention.tone}
    >
      {attention.label}
    </StatusTag>
  );
}
function Priority({ row }: { row: Notification }) {
  const priority = ALERT_PRIORITIES[row.priority];
  return (
    <StatusTag family="priority" dimension="Prioridad" tone={priority.tone}>
      {priority.label}
    </StatusTag>
  );
}

export function NotificationCenter({
  contextId,
  csrfToken,
  initialSummary,
  initialPinned,
  initialPage,
  initialFailure,
  initialFilter = "todas",
  initialCursor = null,
  initialPresentation = DEFAULT_PRESENTATION,
  timeZone,
  initialNow,
}: {
  contextId: string;
  csrfToken: string;
  initialSummary: NotificationSummary | null;
  initialPinned: NotificationPage | null;
  initialPage: NotificationPage | null;
  initialFailure: { kind: FailureKind; message: string; correlationId?: string | undefined } | null;
  initialFilter?: FilterId;
  initialCursor?: string | null;
  initialPresentation?: Presentation;
  timeZone: string | null;
  initialNow: number;
}) {
  const { online } = useAccountAccess();
  const wide = useWide();
  const hydrated = useHydrated();
  const [summary, setSummary] = useState(initialSummary),
    [pinned, setPinned] = useState(initialPinned?.items ?? []),
    [items, setItems] = useState(initialPage?.items ?? []),
    [nextCursor, setNextCursor] = useState(initialPage?.page.nextCursor ?? null),
    [filter, setFilter] = useState<FilterId>(initialFilter),
    [presentation, setPresentation] = useState(initialPresentation),
    [failure, setFailure] = useState<Failure | typeof initialFailure>(initialFailure),
    [loading, setLoading] = useState(false),
    [message, setMessage] = useState(""),
    [selected, setSelected] = useState<Notification | null>(null),
    [settled, setSettled] = useState(0),
    [now, setNow] = useState(initialNow);
  const headers = useRef({ "x-ice24-workspace-context": contextId });
  const filterRef = useRef<FilterId>(initialFilter);
  const sortRef = useRef<SortId>(initialPresentation.sort);
  const pageDepth = useRef(1);
  const startCursor = useRef(initialCursor);
  const [rowCursors, setRowCursors] = useState(
    new Map((initialPage?.items ?? []).map((n) => [n.id, initialCursor])),
  );
  // A slower refresh must never replace the result of a newer filter or action.
  const requestVersion = useRef(0);
  const selectedRef = useRef<Notification | null>(null);
  const confirmed = useRef(new Map<string, Notification>());
  const pendingConfirmations = useRef(new Set<string>());
  const select = (value: Notification | null) => {
    selectedRef.current = value;
    setSelected(value);
  };
  const setQueryFailure = useCallback((cause: unknown, fallback: string) => {
    const nextFailure = toFailure(cause, fallback);
    setFailure(nextFailure);
    if (nextFailure.kind === "forbidden" || nextFailure.kind === "session") {
      confirmed.current.clear();
      pendingConfirmations.current.clear();
      selectedRef.current = null;
      setSelected(null);
      setMessage("");
    }
  }, []);
  const reconcile = useCallback((received: Notification[]) => {
    const latest = new Map<string, Notification>();
    for (const item of received) {
      const known = confirmed.current.get(item.id);
      if (known && item.audit.version >= known.audit.version)
        pendingConfirmations.current.delete(item.id);
      const previous = latest.get(item.id) ?? known;
      latest.set(
        item.id,
        previous && previous.audit.version > item.audit.version ? previous : item,
      );
    }
    // Only IDs returned by an authorized query can use a retained confirmation.
    for (const [id, item] of latest) if (confirmed.current.has(id)) confirmed.current.set(id, item);
    return {
      latest,
      stale: received.some((item) => latest.get(item.id)!.audit.version > item.audit.version),
    };
  }, []);
  const get = useCallback(
    async (path: string): Promise<unknown> =>
      (
        await request(
          path,
          { cache: "no-store", headers: headers.current },
          "No fue posible consultar los avisos.",
        )
      ).json(),
    [],
  );
  const fetchPage = useCallback(
    async (query: string, cursor: string | null = null) => {
      const params = new URLSearchParams(query);
      params.set("limit", "20");
      if (cursor) params.set("cursor", cursor);
      return notificationPageSchema.parse(await get(`/api/notifications?${params}`));
    },
    [get],
  );
  const refresh = useCallback(
    async (target: FilterId = filterRef.current) => {
      const version = ++requestVersion.current;
      setLoading(true);
      try {
        const [summaryBody, pinnedPage, firstPage] = await Promise.all([
          get("/api/notifications?view=summary"),
          fetchPage(PINNED_FILTER.query),
          fetchPage(apiQuery(target, sortRef.current), startCursor.current),
        ]);
        const collected = [...firstPage.items];
        const cursors = new Map(firstPage.items.map((n) => [n.id, startCursor.current]));
        let cursor = firstPage.page.nextCursor;
        for (let depth = 1; depth < pageDepth.current && cursor; depth += 1) {
          const page = await fetchPage(apiQuery(target, sortRef.current), cursor);
          for (const n of page.items) cursors.set(n.id, cursor);
          collected.push(...page.items);
          cursor = page.page.nextCursor;
        }
        const selectedId = selectedRef.current?.id;
        let current =
          [...pinnedPage.items, ...collected].find((item) => item.id === selectedId) ?? null;
        if (selectedId && !current) {
          try {
            current = notificationSchema.parse(await get(`/api/notifications/${selectedId}`));
          } catch (cause) {
            const classified = toFailure(cause, "No fue posible consultar el aviso seleccionado.");
            if (classified.kind !== "not_found") throw cause;
          }
        }
        if (version !== requestVersion.current) return;
        const queriedSummary = notificationSummarySchema.parse(summaryBody);
        if (selectedId && !current) {
          confirmed.current.delete(selectedId);
          pendingConfirmations.current.delete(selectedId);
        }
        const { latest, stale } = reconcile([
          ...pinnedPage.items,
          ...collected,
          ...(current ? [current] : []),
        ]);
        current = current ? latest.get(current.id)! : null;
        setRowCursors(cursors);
        setSummary(stale || pendingConfirmations.current.size > 0 ? null : queriedSummary);
        setPinned(
          pinnedPage.items.map((item) => latest.get(item.id)!).filter((item) => item.pinned),
        );
        setItems(
          collected
            .map((item) => latest.get(item.id)!)
            .filter((item) => matchesFilter(item, target)),
        );
        setNextCursor(cursor);
        setFailure(null);
        if (current && selectedRef.current?.id === current.id) {
          selectedRef.current = current;
          setSelected(current);
        } else if (selectedId && selectedRef.current?.id === selectedId) {
          selectedRef.current = null;
          setSelected(null);
          setMessage("El aviso seleccionado ya no está disponible. Elige otro aviso.");
        }
      } catch (cause) {
        if (version === requestVersion.current)
          setQueryFailure(cause, "No fue posible consultar los avisos.");
      } finally {
        if (version === requestVersion.current) setLoading(false);
      }
    },
    [fetchPage, get, reconcile, setQueryFailure],
  );
  const { act, pending, busy, actionFailure, setActionFailure } = useAlertActions({
    contextId,
    csrfToken,
    refresh,
    onStart: () => setMessage(""),
    onConfirmed: (updated) => {
      const previous = confirmed.current.get(updated.id);
      if (previous && previous.audit.version > updated.audit.version) updated = previous;
      confirmed.current.set(updated.id, updated);
      pendingConfirmations.current.add(updated.id);
      setItems((previous) =>
        previous
          .map((n) => (n.id === updated.id ? updated : n))
          .filter((item) => matchesFilter(item, filterRef.current)),
      );
      setPinned((previous) =>
        previous.map((n) => (n.id === updated.id ? updated : n)).filter((n) => n.pinned),
      );
      // Aggregates are unknown until their own authorized query succeeds.
      setSummary(null);
      if (selectedRef.current?.id === updated.id) select(updated);
    },
    onDone: (updated) => {
      // Refresh may have returned a newer version or revoked access to the selection.
      if (selectedRef.current?.id === updated.id)
        setMessage(`«${updated.title}»: ${statusLabel(updated.status)}. El cambio quedó auditado.`);
      setSettled((value) => value + 1);
    },
  });
  useEffect(() => {
    const tick = () => {
      setNow(Date.now());
      if (document.visibilityState === "visible" && !busy && !loading) void refresh();
    };
    const timer = window.setInterval(tick, SUMMARY_REFRESH_MS);
    document.addEventListener("visibilitychange", tick);
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", restore);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("pageshow", restore);
    };
  }, [refresh, busy, loading]);
  useEffect(() => {
    if (settled && focusLost()) focusPanelHeading();
  }, [settled]);
  const selectedId = selected?.id;
  useEffect(() => {
    // Opening the panel narrows the list: keep the chosen row in view.
    if (selectedId)
      document.getElementById(rowLinkId(selectedId))?.scrollIntoView?.({ block: "nearest" });
  }, [selectedId]);
  const closingRow = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!selectedId && closingRow.current) {
      focusPanelRow(closingRow.current, "all-heading");
      closingRow.current = null;
    }
  }, [selectedId]);
  function closePanel() {
    closingRow.current = selected ? rowLinkId(selected.id) : null;
    select(null);
    setActionFailure(null);
  }
  // The click is the intent. Mounting, focus, prefetch, refresh and resize only read data.
  async function markRead(notification: Notification) {
    if (notification.status !== "unread" || !online) return;
    const updated = await act(notification, "read");
    if (!updated && wide)
      setMessage("No se pudo registrar la lectura. El aviso conserva su estado anterior.");
  }
  const readLater = useRef<string | null>(null);
  useEffect(() => {
    if (busy || loading || !selected || readLater.current !== selected.id) return;
    readLater.current = null;
    void markRead(selected);
  });
  async function openDetail(notification: Notification, event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    const working = busy || loading;
    if (working && !wide) return;
    const href = rowHref(notification);
    if (wide) {
      // A new selection mounts its own panel, which takes focus; the same one is focused again.
      if (selectedRef.current?.id === notification.id) focusPanelHeading();
      select(notification);
    }
    // The list stays usable while another request runs; that click's read waits for its turn.
    readLater.current = working ? notification.id : null;
    if (working) return;
    await markRead(notification);
    if (!wide) window.location.assign(href);
  }
  async function loadMore() {
    if (!nextCursor || busy || loading) return;
    const version = ++requestVersion.current;
    setLoading(true);
    try {
      const page = await fetchPage(apiQuery(filterRef.current, sortRef.current), nextCursor);
      if (version !== requestVersion.current) return;
      const { latest, stale } = reconcile(page.items);
      const reconciled = page.items.map((item) => latest.get(item.id)!);
      setRowCursors(
        (current) => new Map([...current, ...page.items.map((n) => [n.id, nextCursor] as const)]),
      );
      setItems((current) =>
        [...new Map([...current, ...reconciled].map((n) => [n.id, n])).values()].filter((item) =>
          matchesFilter(item, filterRef.current),
        ),
      );
      const selectedId = selectedRef.current?.id;
      if (selectedId && latest.has(selectedId)) select(latest.get(selectedId)!);
      if (stale || pendingConfirmations.current.size > 0) setSummary(null);
      setNextCursor(page.page.nextCursor);
      pageDepth.current += 1;
      setFailure(null);
    } catch (cause) {
      if (version === requestVersion.current)
        setQueryFailure(cause, "No fue posible cargar más avisos.");
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }
  const rowHref = (notification: Notification) =>
    detailHref(notification.id, filter, rowCursors.get(notification.id), presentation);
  function changeView(view: Presentation["view"]) {
    const next = { ...presentation, view };
    setPresentation(next);
    window.history.replaceState(
      window.history.state,
      "",
      filterHref(filter, startCursor.current, next),
    );
  }
  function choose(next: FilterId, sort: SortId = sortRef.current) {
    if (busy) return;
    filterRef.current = next;
    sortRef.current = sort;
    const shown = { ...presentation, sort };
    setPresentation(shown);
    pageDepth.current = 1;
    startCursor.current = null;
    setRowCursors(new Map());
    setFilter(next);
    select(null);
    setItems([]);
    setNextCursor(null);
    setActionFailure(null);
    setMessage("");
    window.history.replaceState(window.history.state, "", filterHref(next, null, shown));
    void refresh(next);
  }
  // Pinned alerts lead «Todas» in its usual order, once each. Any other filter or order chosen by
  // the person shows exactly its own query.
  const visible = [
    ...new Map(
      (filter === "todas" && presentation.sort === "recent" ? [...pinned, ...items] : items).map(
        (notification) => [notification.id, notification],
      ),
    ).values(),
  ];
  const cardFailure =
    actionFailure && inCard(actionFailure.failure) && selected?.id === actionFailure.notificationId
      ? actionFailure
      : null;
  const denied = failure?.kind === "forbidden" || failure?.kind === "session";
  const zone = summary?.timeZone === undefined ? timeZone : summary.timeZone;
  const metric = (id: FilterId, label: string, value: number | undefined) => ({
    id,
    label,
    value: failure ? undefined : value,
    current: filter === id,
    href: filterHref(filter === id ? "todas" : id, null, presentation),
  });
  const detailLink = (notification: Notification, current: boolean) => (
    <a
      className={buttonClassName({ variant: "secondary" })}
      href={rowHref(notification)}
      id={rowLinkId(notification.id)}
      data-row-link=""
      aria-current={current ? "true" : undefined}
      aria-controls={wide && current ? PANEL_ID : undefined}
      onClick={(event) => void openDetail(notification, event)}
    >
      Ver detalle
    </a>
  );
  // The panel takes most of the width: the same rows stay as cards beside it.
  const asTable = presentation.view === "lista" && !(wide && selected);
  return (
    <PageWidth
      as="main"
      id="main-content"
      className="alert-layout ids-layout"
      data-page-ready={String(hydrated)}
    >
      <PageHeader
        title="Avisos"
        description="Revisa lo urgente y da seguimiento a cada aviso."
        actions={
          !denied && (
            <Button
              variant="secondary"
              icon="refresh"
              loading={loading}
              disabled={!hydrated || busy || !online}
              onClick={() => void refresh()}
            >
              Actualizar avisos
            </Button>
          )
        }
      />
      {failure && (
        <ServiceState
          kind={failure.kind}
          message={failure.message}
          correlationId={failure.correlationId}
          onRetry={denied ? undefined : () => void refresh()}
          retryLabel="Reintentar consulta"
        />
      )}
      {actionFailure && !cardFailure && (
        <ServiceState
          kind={actionFailure.failure.kind}
          message={actionFailure.failure.message}
          onRetry={
            actionFailure.failure.kind === "offline" || actionFailure.failure.kind === "conflict"
              ? () => void refresh()
              : undefined
          }
          retryLabel="Actualizar vista"
        />
      )}
      <LiveRegion role="status" className="alert-message">
        {denied ? "" : message}
      </LiveRegion>
      {!denied && (
        <>
          <MetricLinks
            label="Resumen de avisos"
            action="Ver avisos"
            onSelect={(id) => choose(filter === id ? "todas" : (id as FilterId))}
            items={[
              metric(PINNED_FILTER.id, "Críticas pendientes de enterado", summary?.pinned),
              metric("en-atencion", "En atención", summary?.inProgress),
              metric("resueltas", "Resueltas", summary?.resolved),
            ]}
          />
          <div
            className="alert-workspace"
            data-panel={(wide && selected !== null) || undefined}
            aria-busy={busy || loading || undefined}
          >
            <section aria-labelledby="all-heading" className="alert-section">
              <div className="alert-list-heading">
                <h2 id="all-heading" tabIndex={-1}>
                  Lista de avisos
                </h2>
                {loading && <p>Actualizando…</p>}
                <div className="alert-list-controls">
                  <Select
                    id="alert-filter"
                    label="Filtrar avisos"
                    value={filter}
                    disabled={!hydrated || busy}
                    onChange={(event) => choose(event.target.value as FilterId)}
                    options={FILTERS.map(({ id, label }) => ({ value: id, label }))}
                  />
                  <Select
                    label="Ordenar por"
                    value={presentation.sort}
                    disabled={!hydrated || busy}
                    onChange={(event) => choose(filter, event.target.value as SortId)}
                    options={Object.entries(SORTS).map(([value, label]) => ({ value, label }))}
                  />
                  <ViewSwitcher
                    label="Vista de avisos"
                    value={presentation.view}
                    disabled={!hydrated}
                    onChange={changeView}
                  />
                </div>
              </div>
              {filter !== "todas" && (
                <div className="alert-applied" role="group" aria-label="Filtros activos">
                  <Button
                    size="sm"
                    variant="secondary"
                    icon="close"
                    iconPosition="end"
                    disabled={busy}
                    aria-label={`Quitar filtro: ${filterOf(filter).label}`}
                    onClick={() => {
                      document.getElementById("alert-filter")?.focus();
                      choose("todas");
                    }}
                  >
                    1 filtro · {filterOf(filter).label}
                  </Button>
                </div>
              )}
              {!failure && !loading && visible.length === 0 ? (
                <ServiceState
                  kind="empty"
                  title={
                    filter === "todas"
                      ? "No tienes avisos pendientes."
                      : "No hay avisos que coincidan con este filtro."
                  }
                  message={
                    filter === "todas"
                      ? "Los avisos nuevos aparecerán aquí; los críticos quedan fijados hasta «Enterado»."
                      : "Elige «Todas» para revisar los demás avisos."
                  }
                >
                  {filter !== "todas" && (
                    <Button variant="secondary" onClick={() => choose("todas")}>
                      Ver todas
                    </Button>
                  )}
                </ServiceState>
              ) : asTable ? (
                <Table
                  caption="Avisos"
                  captionHidden
                  rows={visible}
                  getRowId={(row) => row.id}
                  className="alert-table"
                  scrollable
                  getRowHref={rowHref}
                  getRowLinkId={(row) => rowLinkId(row.id)}
                  rowLinkLabel="Ver detalle"
                  getRowLabel={(row) => row.title}
                  onRowLinkClick={(row, event) => void openDetail(row, event)}
                  sortMode="server"
                  sort={{
                    columnId: presentation.sort.startsWith("priority") ? "priority" : "date",
                    direction:
                      presentation.sort === "oldest" || presentation.sort === "priority-asc"
                        ? "ascending"
                        : "descending",
                  }}
                  columns={[
                    {
                      id: "title",
                      header: "Aviso",
                      mobile: "title",
                      cell: (row) => (
                        <>
                          <strong>{row.title}</strong>
                          <span className="alert-table-place">{placeLabel(row)}</span>
                          {row.pinned && (
                            <span className="alert-row-pinned">
                              <Icon name="pin" size={16} />
                              Fijada
                            </span>
                          )}
                        </>
                      ),
                    },
                    { id: "priority", header: "Prioridad", cell: (row) => <Priority row={row} /> },
                    { id: "reading", header: "Lectura", cell: (row) => <Reading row={row} /> },
                    { id: "attention", header: "Atención", cell: (row) => <Attention row={row} /> },
                    {
                      id: "date",
                      header: "Fecha",
                      cell: (row) => (
                        <time dateTime={row.occurredAt}>
                          {formatOperationalDate(row.occurredAt, zone)}
                        </time>
                      ),
                    },
                  ]}
                />
              ) : (
                <ul className="alert-list">
                  {visible.map((notification) => {
                    const current = selected?.id === notification.id;

                    return (
                      <li
                        key={notification.id}
                        className="alert-row"
                        data-selected={current || undefined}
                        data-status={notification.status}
                        aria-labelledby={`alert-title-${notification.id}`}
                      >
                        <div className="alert-row-meta">
                          <Priority row={notification} />
                          <Reading row={notification} />
                          <Attention row={notification} />
                        </div>
                        <div className="alert-row-flags">
                          {notification.pinned && (
                            <span className="alert-row-pinned">
                              <Icon name="pin" size={16} />
                              Fijada
                            </span>
                          )}
                          {current && (
                            <span className="alert-row-selected">
                              <Icon name="check-circle" size={16} />
                              Seleccionado
                            </span>
                          )}
                        </div>
                        <h3 id={`alert-title-${notification.id}`} className="alert-title">
                          {notification.title}
                        </h3>
                        <p className="alert-row-message">{notification.message}</p>
                        {notification.place && (
                          <p className="alert-table-place">{notification.place}</p>
                        )}
                        <div className="alert-row-footer">
                          <time dateTime={notification.occurredAt}>
                            {formatOperationalDate(notification.occurredAt, zone)}
                            <span>{formatElapsed(notification.occurredAt, now)}</span>
                          </time>
                          {detailLink(notification, current)}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              {nextCursor && (
                <Button
                  variant="secondary"
                  disabled={busy || loading || !online}
                  onClick={() => void loadMore()}
                >
                  Cargar más avisos
                </Button>
              )}
            </section>
            {wide && selected && (
              <div id={PANEL_ID} className="alert-panel">
                <Panel
                  key={selected.id}
                  mode="consulta"
                  open
                  onClose={closePanel}
                  title="Detalle del aviso"
                  closeLabel="Cerrar detalle"
                  headerActions={
                    <ButtonLink size="sm" href={rowHref(selected)}>
                      Abrir página
                    </ButtonLink>
                  }
                >
                  <p className="alert-help">
                    «Enterado» confirma que viste el aviso y lo desfija, pero no lo resuelve.
                    «Resuelta» sólo es posible cuando la causa vinculada ya está cerrada.
                  </p>
                  <AlertCard
                    notification={selected}
                    as="article"
                    busy={busy || loading}
                    pending={pending?.id === selected.id ? pending.action : null}
                    online={online}
                    failure={cardFailure}
                    onAction={(n, a) => void act(n, a)}
                    onRefresh={() => {
                      setActionFailure(null);
                      void refresh();
                    }}
                    timeZone={zone}
                    now={now}
                    open
                  />
                </Panel>
              </div>
            )}
          </div>
          <p className="alert-help">
            {zone ? `Fechas en la hora de la cuenta: ${zone}` : "Zona horaria no disponible"}
          </p>
        </>
      )}
    </PageWidth>
  );
}
