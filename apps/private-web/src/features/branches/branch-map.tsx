"use client";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Button } from "@ice24/ui";
import type { mountMap, Point } from "./map-adapter";

type Editor = {
  draft: Point | null;
  move: (point: Point | null) => void;
  commit: (point: Point | null) => void;
  warning: boolean;
  disabled: boolean;
};

export function BranchMap({ point, editor }: { point: Point | null; editor?: Editor }) {
  const [status, setStatus] = useState<"closed" | "loading" | "ready" | "failed">("closed");
  const [scale, setScale] = useState(100);
  const [message, announce] = useState("");
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<ReturnType<typeof mountMap> | null>(null);
  const open = status === "loading" || status === "ready";
  const move = editor?.move;
  const editable = !!editor;
  const draft = editor?.draft;
  const visible = draft ?? point;
  const currentPoint = useEffectEvent(() => visible);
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
  return (
    <section className="branch-map" aria-label="Ubicación en el mapa">
      <strong>Ubicación en el mapa</strong>
      <p>
        El mapa se carga desde OpenFreeMap, un servicio externo que recibe tu dirección IP y la zona
        visible. No se envían la dirección ni el código postal.
      </p>
      {status === "failed" && (
        <p role="alert">
          No se pudo cargar el mapa. Revisa tu conexión y el soporte de WebGL del navegador.{" "}
          {editor && "Puedes escribir las coordenadas a mano."}
        </p>
      )}
      <div className="branches-actions">
        <Button variant="secondary" onClick={toggle} disabled={open && !!draft}>
          {open ? "Cerrar mapa" : status === "failed" ? "Reintentar" : "Mostrar mapa"}
        </Button>
        {editable && (point || draft) && (
          <Button variant="secondary" onClick={() => editor.commit(null)}>
            Quitar ubicación
          </Button>
        )}
      </div>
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
          {status === "ready" && (
            <>
              <div className="branches-actions">
                <Button variant="secondary" onClick={() => map.current?.zoom(1)}>
                  Acercar
                </Button>
                <Button variant="secondary" onClick={() => map.current?.zoom(-1)}>
                  Alejar
                </Button>
                {editable && (
                  <Button variant="secondary" onClick={() => map.current?.center()}>
                    Colocar pin en el centro
                  </Button>
                )}
              </div>
              {editable && (
                <>
                  <p>
                    Toca el mapa o arrastra el pin. Con el pin enfocado, usa las flechas para
                    moverlo y Re Pág o Av Pág para cambiar el paso.
                  </p>
                  <p role="status">
                    Pasos de {scale} {scale === 1 ? "metro" : "metros"}. {message}
                  </p>
                </>
              )}
            </>
          )}
        </>
      )}
      {editor && draft && (
        <>
          <p>
            Pin provisional · {draft[1].toFixed(6)}, {draft[0].toFixed(6)}
          </p>
          {editor.warning && (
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
          <div className="branches-actions">
            <Button onClick={() => editor.commit(draft)}>Usar esta ubicación</Button>
            <Button
              variant="secondary"
              onClick={() => {
                editor.move(null);
                announce("");
              }}
            >
              Cancelar
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
