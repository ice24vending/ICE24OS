"use client";

import {
  useEffect,
  useId,
  useRef,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import { IconButton } from "./button.js";
import { Dialog } from "./dialog.js";
import { cx } from "./shared.js";

export interface PanelProps {
  readonly open: boolean;
  /**
   * Escape, «Cerrar» and (modal only) the backdrop. The host decides: it may keep the panel open to
   * confirm discarding unsaved changes.
   */
  readonly onClose: () => void;
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly children?: ReactNode;
  readonly footer?: ReactNode;
  /**
   * `consulta`: non-modal on wide screens; the list beside it stays usable, focus is not trapped
   * (Avisos, Archivos › Detalles). Below 64rem it becomes a full-width modal panel.
   * `tarea`: always modal; focus stays inside and the page is inert (Subir archivo).
   */
  readonly mode: "consulta" | "tarea";
  /** Next to «Cerrar», e.g. «Abrir página». */
  readonly headerActions?: ReactNode;
  /** `false` while an operation runs: neither Escape nor «Cerrar» can interrupt it. */
  readonly dismissible?: boolean | undefined;
  readonly closeLabel?: string | undefined;
  readonly className?: string | undefined;
}

const WIDE = "(min-width: 64rem)";
const subscribe = (listener: () => void) => {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};
const wideScreen = () => window.matchMedia(WIDE).matches;

/**
 * Side panel (UXD-20) with two explicit behaviors. A consultation panel shows details next to the
 * list that opened it; a task panel is a modal side sheet built on Dialog. The host places a
 * consultation panel in its layout (e.g. a two-column grid) and renders it only while open.
 */
export function Panel({
  mode,
  open,
  onClose,
  title,
  description,
  children,
  footer,
  headerActions,
  dismissible = true,
  closeLabel = "Cerrar",
  className,
}: PanelProps) {
  const wide = useSyncExternalStore(subscribe, wideScreen, () => false);
  if (mode === "tarea" || !wide)
    return (
      <Dialog
        open={open}
        onClose={onClose}
        title={title}
        description={description}
        footer={footer}
        placement="side"
        headerActions={headerActions}
        dismissible={dismissible}
        closeLabel={closeLabel}
        className={cx("ids-panel--modal", className)}
      >
        {children}
      </Dialog>
    );
  return (
    <ConsultationPanel
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={footer}
      headerActions={headerActions}
      dismissible={dismissible}
      closeLabel={closeLabel}
      className={className}
    >
      {children}
    </ConsultationPanel>
  );
}

function ConsultationPanel({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  headerActions,
  dismissible,
  closeLabel,
  className,
}: Omit<PanelProps, "mode">) {
  const id = useId();
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const node = panel.current;
    const heading = node?.querySelector<HTMLElement>(".ids-panel__title");
    heading?.focus();
    return () => {
      // Back to the opener only if focus was in the panel; never pull it away from the list.
      const active = document.activeElement;
      const inPanel = active === null || active === document.body || node?.contains(active);
      if (inPanel && opener?.isConnected) opener.focus();
    };
  }, [open]);

  if (!open) return null;
  const keyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    if (dismissible) onClose();
  };
  return (
    <section
      ref={panel}
      aria-labelledby={`${id}-title`}
      aria-describedby={description ? `${id}-description` : undefined}
      className={cx("ids-panel", className)}
      onKeyDown={keyDown}
    >
      <header className="ids-panel__header">
        <h2 id={`${id}-title`} className="ids-panel__title" tabIndex={-1}>
          {title}
        </h2>
        {headerActions}
        {dismissible && (
          <IconButton icon="close" label={closeLabel ?? "Cerrar"} size="sm" onClick={onClose} />
        )}
      </header>
      {description && (
        <p id={`${id}-description`} className="ids-panel__description">
          {description}
        </p>
      )}
      {children !== undefined && <div className="ids-panel__body">{children}</div>}
      {footer && <div className="ids-panel__footer">{footer}</div>}
    </section>
  );
}
