"use client";
import { useCallback, useEffect, useState } from "react";
import { notificationSchema, type Notification } from "@ice24/contracts";
import { ALERT_STATUSES, Button, DetailLayout, LiveRegion, PageWidth } from "@ice24/ui";
import { useAccountAccess } from "../account-shell/access-provider";
import {
  request,
  toFailure,
  type Failure,
  type FailureKind,
} from "../../components/system-state/failure";
import { ServiceState } from "../../components/system-state/service-state";
import { ReturnLink, rowLinkId } from "../navigation/return-focus";
import { AlertCard, useAlertActions, useHydrated } from "./center";

/** `/notifications/[id]` (UXD-05): the alert detail below 1280 px and for direct links. */
export function NotificationDetailScreen({
  id,
  contextId,
  csrfToken,
  initial,
  failure,
  backHref,
  timeZone,
  initialNow,
}: {
  id: string;
  contextId: string;
  csrfToken: string;
  initial: Notification | null;
  failure: { kind: FailureKind; message: string; correlationId?: string | undefined } | null;
  backHref: string;
  timeZone: string | null;
  initialNow: number;
}) {
  const { online } = useAccountAccess();
  const [notification, setNotification] = useState(initial),
    [message, setMessage] = useState(""),
    [settled, setSettled] = useState(0),
    [readFailed, setReadFailed] = useState(false),
    [loadFailure, setLoadFailure] = useState<Failure | typeof failure>(failure),
    [refreshing, setRefreshing] = useState(false),
    [now, setNow] = useState(initialNow);
  const hydrated = useHydrated();
  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const response = await request(
        `/api/notifications/${id}`,
        { cache: "no-store", headers: { "x-ice24-workspace-context": contextId } },
        "No fue posible consultar el aviso.",
      );
      const received = notificationSchema.parse(await response.json());
      setNotification((previous) =>
        previous && previous.id === received.id && previous.audit.version > received.audit.version
          ? previous
          : received,
      );
      setLoadFailure(null);
      setNow(Date.now());
    } catch (cause) {
      const nextFailure = toFailure(cause, "No fue posible consultar el aviso.");
      setLoadFailure(nextFailure);
      if (["not_found", "forbidden", "session"].includes(nextFailure.kind)) {
        setNotification(null);
        setMessage("");
        setReadFailed(false);
      }
    } finally {
      setRefreshing(false);
      setSettled((count) => count + 1);
    }
  }, [contextId, id]);
  const { act, pending, busy, actionFailure, setActionFailure } = useAlertActions({
    contextId,
    csrfToken,
    refresh,
    onConfirmed: setNotification,
    onStart: () => setMessage(""),
    onDone: (updated) => {
      setMessage(
        `«${updated.title}»: ${ALERT_STATUSES[updated.status].label}. El cambio quedó auditado.`,
      );
      setSettled((count) => count + 1);
    },
  });
  async function markRead() {
    if (!notification || busy || refreshing || !online) return;
    setReadFailed(false);
    const updated = await act(notification, "read");
    if (!updated) {
      setReadFailed(true);
      return;
    }
    setMessage(`«${updated.title}»: Leída. Esto no marca enterado ni resuelve el aviso.`);
    setSettled((count) => count + 1);
  }
  useEffect(() => {
    const active = document.activeElement;
    if (!settled || (active && active !== document.body && active.isConnected)) return;
    // The button that was used is gone: focus the title, never the announced message.
    const heading = document.querySelector<HTMLHeadingElement>("#main-content h1");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus();
    }
  }, [settled]);

  const title = notification?.title ?? "Aviso";
  useEffect(() => {
    document.title = `${title} · ICE24 OS`;
  }, [title]);
  return (
    <PageWidth
      as="main"
      variant="reading"
      id="main-content"
      aria-label={title}
      className="alert-layout alert-detail-page"
      data-page-ready={String(hydrated)}
      data-page-breadcrumbs="true"
    >
      <DetailLayout
        title={title}
        identifier="Aviso"
        description={
          timeZone ? `Fechas en la zona de la cuenta: ${timeZone}.` : "Zona horaria no disponible."
        }
        actions={
          notification?.status === "unread" ? (
            <Button
              variant="secondary"
              disabledReason={
                !online
                  ? "Necesitas conexión para actualizar el aviso."
                  : (busy || refreshing) && pending?.action !== "read"
                    ? "Espera a que termine la acción en curso."
                    : undefined
              }
              loading={pending?.action === "read"}
              loadingLabel="Marcando como leída"
              onClick={() => void markRead()}
            >
              Marcar leída
            </Button>
          ) : undefined
        }
        breadcrumbs={[{ label: "Avisos", href: backHref }, { label: title }]}
        backLink={<ReturnLink href={backHref} linkId={rowLinkId(id)} listName="avisos" />}
        status={
          !notification ? (
            <ServiceState
              kind={loadFailure?.kind ?? "not_found"}
              message={loadFailure?.message ?? "Este aviso ya no está disponible."}
              correlationId={loadFailure?.correlationId}
              onRetry={
                loadFailure?.kind === "error" || loadFailure?.kind === "offline"
                  ? () => void refresh()
                  : undefined
              }
              retrying={refreshing}
            />
          ) : undefined
        }
        summary={
          notification && (
            <>
              <LiveRegion role="status" className="alert-message">
                {message}
              </LiveRegion>
              {loadFailure && (
                <ServiceState
                  kind={loadFailure.kind}
                  title="No fue posible actualizar el detalle"
                  message="No se pudo volver a consultar el aviso. Se muestra el último estado confirmado."
                  correlationId={loadFailure.correlationId}
                  onRetry={() => void refresh()}
                  retrying={refreshing}
                  retryLabel="Reintentar consulta"
                />
              )}
              {readFailed && (
                <ServiceState
                  kind="error"
                  title="No se pudo marcar como leída"
                  message="El estado no se ha confirmado. Puedes volver a intentarlo."
                  onRetry={() => void markRead()}
                  retryLabel="Reintentar lectura"
                />
              )}
              <div aria-busy={busy || refreshing || undefined}>
                <AlertCard
                  notification={notification}
                  timeZone={timeZone}
                  now={now}
                  as="article"
                  titleAs="h2"
                  busy={busy || refreshing}
                  pending={pending?.id === notification.id ? pending.action : null}
                  online={online}
                  failure={actionFailure?.notificationId === notification.id ? actionFailure : null}
                  onAction={(n, a) => void act(n, a)}
                  onRefresh={() => {
                    setActionFailure(null);
                    void refresh();
                  }}
                  open
                />
              </div>
            </>
          )
        }
      />
    </PageWidth>
  );
}
