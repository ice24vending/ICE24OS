"use client";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { Button, Dialog } from "@ice24/ui";
import type { mountMap, Point } from "./map-adapter";

type Editor = {
  draft: Point | null;
  move: (point: Point | null) => void;
  commit: (point: Point | null) => void;
  warning: boolean;
  disabled: boolean;
};

function gestureHelp(expanded: boolean) {
  if (navigator.maxTouchPoints > 0)
    return expanded
      ? "Arrastra con un dedo para mover el mapa."
      : "Usa dos dedos para mover el mapa.";
  if (expanded) return "Usa la rueda para acercar o alejar.";
  const key = navigator.userAgent.includes("Mac") ? "⌘" : "Ctrl";
  return `Usa ${key} y la rueda para acercar o alejar.`;
}

export function BranchMap({ point, editor }: { point: Point | null; editor?: Editor }) {
  const [status, setStatus] = useState<"closed" | "loading" | "ready" | "failed">("closed");
  const [scale, setScale] = useState(100);
  const [message, announce] = useState("");
  const [expanded, setExpanded] = useState(false);
  const expandButton = useRef<HTMLButtonElement>(null);
  const toggleButton = useRef<HTMLButtonElement>(null);
  const title = useRef<HTMLSpanElement>(null);
  const returning = useRef(false);
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<ReturnType<typeof mountMap> | null>(null);
  const open = status === "loading" || status === "ready";
  const move = editor?.move;
  const editable = !!editor;
  const draft = editor?.draft;
  const visible = draft ?? point;
  const currentPoint = useEffectEvent(() => visible);
  useLayoutEffect(() => {
    if (container.current) map.current?.relocate(container.current, expanded);
  }, [expanded]);
  useEffect(() => {
    if (expanded) title.current?.focus();
    else if (returning.current) {
      returning.current = false;
      (expandButton.current ?? toggleButton.current)?.focus();
    }
  }, [expanded, status]);
  useEffect(() => {
    if (!open) return;
    let disposed = false;
    const fail = () => {
      if (!disposed) setStatus("failed");
    };
    const timeout = window.setTimeout(fail, 15000);
    window.addEventListener("offline", fail);
    void import("./map-adapter")
      .then(({ mountMap }) => {
        if (disposed || !container.current) return;
        map.current = mountMap(container.current, editable, currentPoint(), {
          ready: () => {
            if (!disposed) {
              window.clearTimeout(timeout);
              setStatus("ready");
            }
          },
          fail,
          move: (p) => move?.(p),
          announce,
          scale: (meters) => {
            setScale(meters);
            announce("");
          },
        });
      })
      .catch(fail);
    return () => {
      disposed = true;
      window.clearTimeout(timeout);
      window.removeEventListener("offline", fail);
      map.current?.destroy();
      map.current = null;
    };
  }, [open, editable, move]);
  useEffect(() => {
    if (status === "ready") map.current?.sync(visible);
  }, [status, visible]);
  function toggle() {
    setScale(100);
    announce("");
    setStatus(open ? "closed" : "loading");
  }
  const content = (
    <>
      {status === "failed" && (
        <p role="alert">
          No se pudo cargar el mapa. Revisa tu conexión y el soporte de WebGL del navegador.{" "}
          {editor && "Puedes escribir las coordenadas a mano."}
        </p>
      )}
      {(!expanded || status === "failed") && (
        <div className="branches-actions">
          <Button
            ref={toggleButton}
            variant="secondary"
            onClick={toggle}
            disabled={editor?.disabled || (open && !!draft)}
          >
            {open ? "Cerrar mapa" : status === "failed" ? "Reintentar" : "Mostrar mapa"}
          </Button>
          {!expanded && editable && (point || draft) && (
            <Button variant="secondary" onClick={() => editor.commit(null)}>
              Quitar ubicación
            </Button>
          )}
        </div>
      )}
      {open && (
        <>
          {status === "loading" && <p role="status">Cargando mapa…</p>}
          <div ref={container} inert={editor?.disabled} className="branch-map-view" />
          <div className="branch-map-credit">
            <a href="https://openfreemap.org/" rel="noreferrer" target="_blank">
              OpenFreeMap
            </a>
            {" © "}
            <a href="https://openmaptiles.org/" rel="noreferrer" target="_blank">
              OpenMapTiles
            </a>
            {" · Datos de © "}
            <a href="https://www.openstreetmap.org/copyright" rel="noreferrer" target="_blank">
              OpenStreetMap
            </a>
          </div>
        </>
      )}
      <div className="branch-map-tools">
        {status === "ready" && (
          <>
            <p>{gestureHelp(expanded)}</p>
            <div className="branches-actions" inert={editor?.disabled}>
              <Button
                disabled={editor?.disabled}
                variant="secondary"
                onClick={() => map.current?.zoom(1)}
              >
                Acercar
              </Button>
              <Button
                disabled={editor?.disabled}
                variant="secondary"
                onClick={() => map.current?.zoom(-1)}
              >
                Alejar
              </Button>
              {!expanded && (
                <Button
                  ref={expandButton}
                  variant="secondary"
                  aria-haspopup="dialog"
                  onClick={() => setExpanded(true)}
                >
                  Ampliar mapa
                </Button>
              )}
              {editable && (
                <Button
                  disabled={editor.disabled}
                  variant="secondary"
                  onClick={() => map.current?.center()}
                >
                  Colocar pin en el centro
                </Button>
              )}
            </div>
            {editable && (
              <>
                <p>
                  Toca el mapa o arrastra el pin. Con el pin enfocado, usa las flechas para moverlo
                  y Re Pág o Av Pág para cambiar el paso.
                </p>
                <p role="status">
                  Pasos de {scale} {scale === 1 ? "metro" : "metros"}. {message}
                </p>
              </>
            )}
          </>
        )}
        {editor && draft && (
          <>
            <p>
              Pin provisional · {draft[1].toFixed(6)}, {draft[0].toFixed(6)}
            </p>
            {!expanded && editor.warning && (
              <p
                role="alert"
                tabIndex={-1}
                ref={(node) => {
                  node?.focus();
                }}
              >
                Confirma o cancela el pin antes de guardar la sucursal.
              </p>
            )}
            <div className="branches-actions" inert={editor.disabled}>
              <Button
                disabled={editor.disabled}
                onClick={() => {
                  editor.commit(draft);
                  title.current?.focus();
                }}
              >
                Usar esta ubicación
              </Button>
              <Button
                disabled={editor.disabled}
                variant="secondary"
                onClick={() => {
                  editor.move(null);
                  announce("");
                  title.current?.focus();
                }}
              >
                {expanded ? "Cancelar pin" : "Cancelar"}
              </Button>
            </div>
          </>
        )}
      </div>
    </>
  );
  return (
    <section className="branch-map" aria-label="Ubicación en el mapa">
      <strong>Ubicación en el mapa</strong>
      <p>
        El mapa se carga desde OpenFreeMap, un servicio externo que recibe tu dirección IP y la zona
        visible. No se envían la dirección ni el código postal.
      </p>
      {expanded ? (
        <Dialog
          open
          className="branch-map-dialog"
          initialFocusRef={title}
          title={
            <span tabIndex={-1} ref={title}>
              Mapa de la sucursal
            </span>
          }
          onClose={() => {
            returning.current = true;
            setExpanded(false);
          }}
        >
          {content}
        </Dialog>
      ) : (
        content
      )}
    </section>
  );
}
