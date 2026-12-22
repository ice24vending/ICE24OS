import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import { Button, LiveRegion } from "@ice24/ui";
import { downloadSessionSchema, type ExecutionEvidence } from "@ice24/contracts";
import { FileUploader } from "../files/uploader";

type Signature = Extract<ExecutionEvidence, { type: "signature" }>;
export type SignatureFile = { fileId: string; fileVersionId: string; sha256: string };

const clock = new Intl.DateTimeFormat("es-MX", {
  timeZone: "America/Mexico_City",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

async function digest(file: Blob) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer())),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}

function SignatureImage({
  fileId,
  sha256,
  file,
  contextId,
  csrfToken,
}: {
  fileId: string;
  sha256: string;
  file: File | undefined;
  contextId: string;
  csrfToken: string;
}) {
  const [src, setSrc] = useState<string>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const reader = new FileReader();
    async function load() {
      // Reuse the verified PNG until navigation. Reopening a draft requires fresh
      // download permission, and the latest file must still match the signed revision.
      let image: Blob | undefined = file;
      if (!image) {
        const body = new FormData();
        body.set("csrfToken", csrfToken);
        body.set("key", crypto.randomUUID());
        body.set("purpose", "Consultar firma de recepción de la orden");
        const session = await fetch(`/api/files/${fileId}/download`, {
          method: "POST",
          body,
          signal,
          headers: { "x-ice24-workspace-context": contextId },
        });
        if (!session.ok) throw new Error();
        const { url } = downloadSessionSchema.parse(await session.json());
        const response = await fetch(url, {
          signal,
          cache: "no-store",
          referrerPolicy: "no-referrer",
        });
        if (!response.ok) throw new Error();
        image = await response.blob();
        if (
          image.type !== "image/png" ||
          image.size > 10 * 1024 * 1024 ||
          (await digest(image)) !== sha256
        )
          throw new Error();
      }
      if (signal.aborted) return;
      reader.onload = () => setSrc(String(reader.result));
      reader.onerror = () => setFailed(true);
      reader.readAsDataURL(image);
    }
    void load().catch(() => {
      if (!signal.aborted) setFailed(true);
    });
    return () => {
      controller.abort();
      reader.abort();
    };
  }, [contextId, csrfToken, file, fileId, sha256]);
  if (failed) return <p>La imagen de la firma no está disponible para consulta.</p>;
  if (!src) return <p>Cargando firma…</p>;
  // eslint-disable-next-line @next/next/no-img-element -- verified in-memory PNG, never the signed URL
  return <img src={src} alt="Firma guardada de quien recibe" onError={() => setFailed(true)} />;
}

export function ExecutionSignature({
  code,
  label,
  value,
  disabled,
  machineId,
  contextId,
  csrfToken,
  onChange,
  onInvalidate,
  onPending,
  persistLocal,
  preview,
}: {
  code: string;
  label: string;
  value: Signature | undefined;
  disabled: boolean;
  machineId: string;
  contextId: string;
  csrfToken: string;
  onChange: (value: Signature) => void;
  onInvalidate: () => void;
  onPending: (code: string, pending: boolean) => void;
  persistLocal?: ((file: File) => Promise<SignatureFile>) | undefined;
  preview?: ReactNode;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pen = useRef<{ id: number; x: number; y: number } | null>(null);
  const attempt = useRef<symbol | null>(null);
  const [name, setName] = useState(value?.name ?? "");
  const [jobTitle, setJobTitle] = useState(value?.jobTitle ?? "");
  const [drawn, setDrawn] = useState(false);
  const [pending, setPending] = useState(false);
  const [upload, setUpload] = useState<{ file: File; hash: string; id: symbol }>();
  const [verified, setVerified] = useState<File>();
  const [message, setMessage] = useState("");
  const reason =
    name.trim().length < 2
      ? !name.trim() && !jobTitle.trim()
        ? "Escribe el nombre y el puesto de quien recibe."
        : "Escribe un nombre de al menos dos caracteres."
      : !jobTitle.trim()
        ? "Escribe el puesto de quien recibe."
        : undefined;
  const locked = disabled || pending;
  const action = useRef<HTMLButtonElement>(null);
  const focusAction = useRef(false);
  useLayoutEffect(() => {
    if (!focusAction.current) return;
    focusAction.current = false;
    action.current?.focus();
  }, [value]);
  useLayoutEffect(() => {
    return () => {
      attempt.current = null;
      pen.current = null;
      onPending(code, false);
    };
  }, [code, onPending]);

  function invalidate(resign = false) {
    if (!value) return;
    focusAction.current = resign;
    setVerified(undefined);
    setMessage(
      resign
        ? "Firma anterior retirada. Vuelve a firmar o confirma sin dibujo."
        : "Cambiaste los datos de quien recibe. La firma ya no es válida. Confirma de nuevo.",
    );
    onInvalidate();
  }
  function clear() {
    const surface = canvas.current;
    surface?.getContext("2d")?.clearRect(0, 0, surface.width, surface.height);
    pen.current = null;
    setDrawn(false);
    setMessage("Dibujo borrado. Recepción pendiente.");
  }
  function point(event: PointerEvent<HTMLCanvasElement>) {
    const surface = event.currentTarget,
      rect = surface.getBoundingClientRect();
    return {
      id: event.pointerId,
      x: ((event.clientX - rect.left) * surface.width) / rect.width,
      y: ((event.clientY - rect.top) * surface.height) / rect.height,
    };
  }
  function finish(message = "") {
    attempt.current = null;
    onPending(code, false);
    setPending(false);
    setUpload(undefined);
    setMessage(message);
  }
  function confirm(file?: SignatureFile) {
    if (disabled || reason || value) return;
    focusAction.current = true;
    setDrawn(false);
    setVerified(upload?.file);
    onChange({
      type: "signature",
      requirementCode: code,
      name: name.trim(),
      jobTitle: jobTitle.trim(),
      confirmed: true,
      confirmedAt: new Date().toISOString(),
      ...file,
    });
    finish();
  }
  async function prepare() {
    const surface = canvas.current;
    if (!surface || !drawn || reason || locked) return;
    if (
      !surface
        .getContext("2d")
        ?.getImageData(0, 0, surface.width, surface.height)
        .data.some((byte) => byte !== 0)
    ) {
      setDrawn(false);
      setMessage("El lienzo está vacío. Dibuja tu firma o confirma sin dibujo.");
      return;
    }
    const id = Symbol();
    attempt.current = id;
    pen.current = null;
    setMessage("Preparando firma…");
    setPending(true);
    onPending(code, true);
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        surface.toBlob(resolve, "image/png"),
      );
      if (!blob?.size) throw new Error();
      if (attempt.current !== id) return;
      const file = new File([blob], "firma-recepcion.png", { type: "image/png" });
      if (persistLocal) {
        const stored = await persistLocal(file);
        if (attempt.current === id) confirm(stored);
      } else {
        const hash = await digest(file);
        if (attempt.current !== id) return;
        setUpload({ file, hash, id });
        setMessage("Sube el archivo y consulta su estado para confirmar la recepción.");
      }
    } catch {
      if (attempt.current === id)
        finish("No se pudo guardar la firma. Revisa el espacio disponible y vuelve a intentarlo.");
    }
  }
  return (
    <section className="execution-signature" aria-labelledby={`signature-${code}`}>
      <h3 id={`signature-${code}`}>{label}</h3>
      <label>
        Nombre de quien recibe
        <input
          value={name}
          maxLength={160}
          disabled={locked}
          onChange={(e) => {
            setName(e.target.value);
            invalidate();
          }}
        />
      </label>
      <label>
        Puesto de quien recibe
        <input
          value={jobTitle}
          maxLength={160}
          disabled={locked}
          onChange={(e) => {
            setJobTitle(e.target.value);
            invalidate();
          }}
        />
      </label>
      <LiveRegion>
        {value
          ? `Firmado por ${value.name}${value.jobTitle ? ", " + value.jobTitle : ""}${value.confirmedAt ? " · " + clock.format(new Date(value.confirmedAt)) : ""}`
          : message || "Recepción pendiente"}
      </LiveRegion>
      {value ? (
        <>
          {value.fileId && value.sha256 ? (
            (preview ?? (
              <>
                {!persistLocal && (
                  <SignatureImage
                    key={value.fileId}
                    fileId={value.fileId}
                    sha256={value.sha256}
                    file={verified}
                    contextId={contextId}
                    csrfToken={csrfToken}
                  />
                )}
                <p>Firma subida y verificada.</p>
              </>
            ))
          ) : (
            <p>Confirmación sin dibujo. No requiere subir un archivo.</p>
          )}
          {!disabled && (
            <div className="execution-actions">
              <Button ref={action} variant="secondary" icon="edit" onClick={() => invalidate(true)}>
                Volver a firmar
              </Button>
            </div>
          )}
        </>
      ) : (
        <div hidden={disabled}>
          <p>
            Quien recibe el trabajo puede confirmar con nombre y puesto o añadir su firma con el
            dedo o lápiz.
          </p>
          <canvas
            className="execution-signature__pad"
            ref={canvas}
            width={640}
            height={240}
            role="img"
            aria-label="Dibujo opcional de la firma de quien recibe"
            onPointerDown={(event) => {
              if (locked || pen.current || event.button !== 0) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              pen.current = point(event);
            }}
            onPointerMove={(event) => {
              const start = pen.current;
              if (locked || start?.id !== event.pointerId) return;
              const end = point(event);
              if (start.x === end.x && start.y === end.y) return;
              const context = event.currentTarget.getContext("2d");
              if (!context) return;
              context.lineWidth = 4;
              context.lineCap = "round";
              context.strokeStyle = getComputedStyle(event.currentTarget).color;
              context.beginPath();
              context.moveTo(start.x, start.y);
              context.lineTo(end.x, end.y);
              context.stroke();
              pen.current = end;
              setDrawn(true);
              if (!drawn) setMessage("");
            }}
            onLostPointerCapture={(event) => {
              if (pen.current?.id === event.pointerId) pen.current = null;
            }}
            onPointerUp={() => {
              pen.current = null;
            }}
            onPointerCancel={() => {
              pen.current = null;
            }}
          />
          <div className="execution-actions">
            <Button
              ref={action}
              variant="primary"
              icon="check-circle"
              disabled={locked}
              disabledReason={reason}
              onClick={() => (drawn ? void prepare() : confirm())}
            >
              {drawn ? "Guardar firma dibujada" : "Confirmar sin dibujo"}
            </Button>
            {drawn && !pending && (
              <Button variant="tertiary" icon="close" disabled={locked} onClick={clear}>
                Borrar firma
              </Button>
            )}
          </div>
        </div>
      )}
      {upload && (
        <>
          <FileUploader
            selectedFile={upload.file}
            resources={[{ type: "machine", id: machineId, label: "Máquina de la orden" }]}
            fixedPurpose="equipment_evidence"
            contextId={contextId}
            csrfToken={csrfToken}
            onVerified={(file) => {
              if (attempt.current !== upload.id || disabled) return;
              if (!file.currentVersionId || file.sha256 !== upload.hash) {
                finish("El archivo no coincide con el dibujo. Intenta subir la firma de nuevo.");
                return;
              }
              confirm({
                fileId: file.id,
                fileVersionId: file.currentVersionId,
                sha256: upload.hash,
              });
            }}
          />
          <Button variant="tertiary" icon="close" onClick={() => finish()}>
            Cancelar carga de firma
          </Button>
        </>
      )}
    </section>
  );
}
