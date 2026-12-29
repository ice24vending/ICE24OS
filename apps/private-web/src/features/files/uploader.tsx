"use client";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { Button, LiveRegion, Panel, Select } from "@ice24/ui";
import { focusPanelRow } from "../navigation/return-focus-panel";
import { FileFilters } from "./filters";
import { FilePicker } from "./file-picker";
import {
  FILE_UPLOAD_PURPOSES,
  downloadSessionSchema,
  fileObjectSchema,
  filePageSchema,
  publicJobSchema,
  uploadSessionSchema,
  type FileListFilters,
  type FileObject,
  type FileUploadPurpose,
} from "@ice24/contracts";
import { useAccountAccess } from "../account-shell/access-provider";
import { request, toFailure, type Failure } from "../../components/system-state/failure";
import { ServiceState } from "../../components/system-state/service-state";
import {
  FilePanelDetails,
  FileTable,
  fileDetailId,
  type FileFeedback,
  type TrackedFile,
} from "./file-card";
import { useUnsavedChanges } from "../context/unsaved-changes";
import { fileStatusLabels, formatSize } from "./model";

export { fileStatusLabels } from "./model";

export type ResourceType = "account" | "branch" | "machine";
export interface ResourceOption {
  type: ResourceType;
  id: string;
  label: string;
}

const hex = (buffer: ArrayBuffer) =>
  [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");

/** Direct PUT to the signed URL, with progress; the bytes never cross the BFF or the API. */
function putToStorage(
  url: string,
  headers: Record<string, string>,
  file: File,
  onProgress: (percent: number) => void,
): Promise<boolean> {
  return new Promise((resolve) => {
    const upload = new XMLHttpRequest();
    upload.open("PUT", url);
    for (const [name, value] of Object.entries(headers)) upload.setRequestHeader(name, value);
    upload.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    upload.onload = () => resolve(upload.status >= 200 && upload.status < 300);
    upload.onerror = () => resolve(false);
    upload.ontimeout = () => resolve(false);
    upload.timeout = 120_000;
    upload.send(file);
  });
}

const noChanges = () => () => undefined;
const clientReady = () => true;
const serverReady = () => false;

export function FileUploader({
  contextId,
  csrfToken,
  resources,
  initialFile,
  canUpload = true,
  onUploaded,
  fixedPurpose,
  onBusyChange,
  selectedFile,
  onVerified,
  enhancedControls = false,
  initialFiles = [],
  nextCursor = null,
  listFailure,
  timeZone: initialTimeZone,
  panels = false,
}: {
  contextId: string;
  csrfToken: string;
  resources: ResourceOption[];
  /** File opened from a link (job, alert or audit), shown with its versions. */
  initialFile?: FileObject | undefined;
  /** Hides upload controls when permission is absent; file consultation stays available. */
  canUpload?: boolean;
  /** Confirmed private upload; caller may associate it while antivirus verification is pending. */
  onUploaded?: (fileId: string) => void;
  fixedPurpose?: FileUploadPurpose;
  onBusyChange?: (busy: boolean) => void;
  selectedFile?: File | undefined;
  onVerified?: (file: FileObject) => void;
  /** Opt-in presentation for Archivos and Reportar una falla; work orders retain their UI. */
  enhancedControls?: boolean;
  initialFiles?: FileObject[] | undefined;
  nextCursor?: string | null | undefined;
  listFailure?: Failure | undefined;
  /** Account zone returned with the file list (N7). */
  timeZone?: string | undefined;
  /** Archivos (UXD-24): list first; upload and details open in side panels, one at a time. */
  panels?: boolean;
}) {
  const access = useAccountAccess();
  const hydrated = useSyncExternalStore(noChanges, clientReady, serverReady);
  const [resourceIndex, setResourceIndex] = useState(0);
  const resource = resources[resourceIndex];
  const purposes = (Object.keys(FILE_UPLOAD_PURPOSES) as FileUploadPurpose[]).filter((purpose) =>
    resource && (!fixedPurpose || fixedPurpose === purpose)
      ? (FILE_UPLOAD_PURPOSES[purpose].entityTypes as readonly string[]).includes(resource.type)
      : false,
  );
  const [purpose, setPurpose] = useState<FileUploadPurpose | "">(purposes[0] ?? "");
  const policy = purpose === "" ? undefined : FILE_UPLOAD_PURPOSES[purpose];
  const [phase, setPhase] = useState<"idle" | "authorizing" | "uploading" | "confirming">("idle");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [failure, setFailure] = useState<Failure | null>(null);
  const [notice, setNotice] = useState("");
  const [filters, setFilters] = useState<FileListFilters>({});
  const listRequest = useRef<AbortController | null>(null);
  useEffect(() => () => listRequest.current?.abort(), []);
  const [cursor, setCursor] = useState(nextCursor);
  const [listBusy, setListBusy] = useState(false);
  const [listError, setListError] = useState(listFailure);
  const [timeZone, setTimeZone] = useState(initialTimeZone);
  const [files, setFiles] = useState<TrackedFile[]>(
    [
      ...initialFiles,
      ...(initialFile && !initialFiles.some((file) => file.id === initialFile.id)
        ? [initialFile]
        : []),
    ].map((file) => ({
      id: file.id,
      name: file.fileName,
      status: file.status,
      jobId: null,
      meta: file,
    })),
  );
  const input = useRef<HTMLInputElement>(null);
  const busy = phase !== "idle";
  // The chosen file lives here, not in the input: closing the panel must not lose it.
  const [draft, setDraft] = useState<File | null>(null);
  const [panel, setPanel] = useState<"upload" | { fileId: string } | null>(
    initialFile ? { fileId: initialFile.id } : null,
  );
  const [feedback, setFeedback] = useState<Readonly<Record<string, FileFeedback>>>({});
  const [listNotice, setListNotice] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const lastPanel = useRef<typeof panel>(null);
  const openId = typeof panel === "object" && panel ? panel.fileId : null;
  const openFile = files.find((file) => file.id === openId);
  const dirty = panels && (busy || draft !== null);
  useUnsavedChanges(dirty);
  useEffect(() => {
    const closed = panel === null ? lastPanel.current : null;
    lastPanel.current = panel;
    // Opened from a link there is no opener to return to: go to the file's own row.
    if (closed !== null && document.activeElement === document.body)
      (closed === "upload"
        ? trigger.current
        : document.getElementById(fileDetailId(closed.fileId))
      )?.focus();
  }, [panel]);
  function closeDetails() {
    // Beside the list this is immediate; behind a modal sheet the sheet restores focus itself.
    if (openId) focusPanelRow(fileDetailId(openId), "file-list-title");
    setPanel(null);
  }
  const tell = (id: string, text: string, failed = false) =>
    setFeedback((current) => ({ ...current, [id]: { text, failed } }));
  useEffect(() => {
    onBusyChange?.(busy);
    // A parent may hide the uploader when the attachment limit is reached after confirmation.
    return () => onBusyChange?.(false);
  }, [busy, onBusyChange]);
  const uploadBlocked = !access.canWrite || !access.online;
  const headers = { "x-ice24-workspace-context": contextId };
  async function loadFiles(next = filters, after = cursor) {
    listRequest.current?.abort();
    const controller = new AbortController();
    listRequest.current = controller;
    setListBusy(true);
    setListError(undefined);
    setListNotice("");
    if (!after) {
      setCursor(null);
      setFiles([]);
    }
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(next)) if (value) params.set(key, value);
    if (after) params.set("cursor", after);
    try {
      const response = await request(
        `/api/files${params.size ? `?${params}` : ""}`,
        { headers, signal: controller.signal, cache: "no-store" },
        "No fue posible consultar los archivos.",
      );
      const page = filePageSchema.parse(await response.json());
      if (controller.signal.aborted) return;
      setFiles((current) => {
        const incoming = page.items.map((file) => ({
          id: file.id,
          name: file.fileName,
          status: file.status,
          jobId: null,
          meta: file,
        }));
        return after
          ? [...current, ...incoming.filter((file) => !current.some((item) => item.id === file.id))]
          : incoming;
      });
      setCursor(page.nextCursor);
      if (page.timeZone) setTimeZone(page.timeZone);
      if (after) setListNotice("Se cargó otra página de archivos.");
    } catch (cause) {
      if (controller.signal.aborted) return;
      const error = toFailure(cause, "No fue posible consultar los archivos.");
      if (error.kind === "forbidden" || error.kind === "session") {
        setPanel(null);
        setFiles([]);
        setCursor(null);
      }
      setListError(error);
    } finally {
      if (!controller.signal.aborted) setListBusy(false);
    }
  }

  function changeFilters(next: FileListFilters) {
    if (openId) setPanel(null);
    setFilters(next);
    void loadFiles(next, null);
  }
  const filtered = Object.keys(filters).length > 0;
  const form = (fields: Record<string, string>) => {
    const data = new FormData();
    data.set("csrfToken", csrfToken);
    data.set("key", crypto.randomUUID());
    for (const [name, value] of Object.entries(fields)) data.set(name, value);
    return data;
  };
  const update = (id: string, patch: Partial<TrackedFile>) =>
    setFiles((current) => current.map((file) => (file.id === id ? { ...file, ...patch } : file)));
  /** Shows a classified failure; a late ACCOUNT_READ_ONLY also updates the shell banner. */
  function fail(cause: unknown, fallback: string, fileId?: string) {
    const classified = toFailure(cause, fallback);
    if (classified.kind === "read_only") access.markReadOnly();
    if (panels && fileId)
      return tell(
        fileId,
        `${classified.message}${classified.correlationId ? ` Referencia: ${classified.correlationId}` : ""}`,
        true,
      );
    if (classified.kind === "conflict" || classified.kind === "offline") setFailure(classified);
    else setError(classified.message);
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setFailure(null);
    setNotice("");
    if (uploadBlocked)
      return setError(
        access.online ? access.blockedText : "Necesitas conexión para subir archivos.",
      );
    const file = selectedFile ?? draft ?? input.current?.files?.[0];
    if (!resource || !policy || purpose === "")
      return setError("Selecciona el recurso y el propósito.");
    if (!file) return setError("Selecciona un archivo.");
    if (!(policy.mediaTypes as readonly string[]).includes(file.type))
      return setError("Ese tipo de archivo no está permitido para este propósito.");
    if (file.size === 0 || file.size > policy.maxSizeBytes)
      return setError(`El archivo debe pesar entre 1 byte y ${formatSize(policy.maxSizeBytes)}.`);
    setPhase("authorizing");
    setProgress(0);
    let fileId: string | null = null;
    try {
      const sha256 = hex(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()));
      const authorized = await request(
        "/api/files/upload-sessions",
        {
          method: "POST",
          headers,
          body: form({
            fileName: file.name,
            mediaType: file.type,
            sizeBytes: String(file.size),
            purpose,
            resourceType: resource.type,
            resourceId: resource.id,
          }),
        },
        "No fue posible autorizar la carga.",
      );
      const session = uploadSessionSchema.parse(await authorized.json());
      fileId = session.fileId;
      setPhase("uploading");
      const stored = await putToStorage(
        session.uploadUrl,
        session.requiredHeaders,
        file,
        setProgress,
      );
      if (!stored) {
        await fetch(`/api/files/${session.fileId}/abort`, {
          method: "POST",
          headers,
          body: form({}),
        }).catch(() => undefined);
        return setError(
          "La subida al almacenamiento privado falló. La carga se canceló; intenta de nuevo.",
        );
      }
      setPhase("confirming");
      let confirmed: Response;
      try {
        confirmed = await request(
          `/api/files/${session.fileId}/complete`,
          {
            method: "POST",
            headers,
            body: form({ uploadToken: session.uploadToken, sha256 }),
          },
          "No fue posible confirmar la carga.",
        );
      } catch (cause) {
        // Without an answer nobody rejected it: the confirmation is simply unknown.
        const { status } = toFailure(cause, "");
        if (filtered) void loadFiles(filters, null);
        else
          setFiles((current) => [
            {
              id: session.fileId,
              name: file.name,
              status: status === 0 || status >= 500 ? "pending" : "rejected",
              jobId: null,
            },
            ...current,
          ]);
        throw cause;
      }
      const job = publicJobSchema.parse(await confirmed.json());
      onUploaded?.(session.fileId);
      if (filtered) void loadFiles(filters, null);
      else
        setFiles((current) => [
          { id: session.fileId, name: file.name, status: "processing", jobId: job.id },
          ...current,
        ]);
      setNotice(
        `Archivo «${file.name}» recibido. Quedó en cuarentena en espera de la verificación antivirus.`,
      );
      if (input.current) input.current.value = "";
      setDraft(null);
    } catch (cause) {
      fail(
        cause,
        fileId
          ? "La carga se interrumpió. Revisa el estado del archivo antes de reintentar."
          : "No fue posible iniciar la carga. Intenta nuevamente.",
      );
    } finally {
      setPhase("idle");
    }
  }

  const report = (file: TrackedFile, text: string) =>
    panels ? tell(file.id, text) : setNotice(text);

  /** FIL-003. `quiet` only updates the status, keeping the message that triggered it. */
  async function refresh(file: TrackedFile, quiet = false) {
    const source = listRequest.current;
    if (!quiet) {
      setError("");
      setFailure(null);
    }
    try {
      const response = await request(
        `/api/files/${file.id}`,
        { headers, cache: "no-store" },
        "No fue posible consultar el archivo.",
      );
      const value = fileObjectSchema.parse(await response.json());
      if (source !== listRequest.current) return;
      if (value.status === "available") onVerified?.(value);
      if (filters.status && filters.status !== value.status) {
        if (openId === file.id) setPanel(null);
        void loadFiles(filters, null);
        setListNotice("El archivo cambió de estado y salió de la selección.");
        return;
      }
      update(file.id, { status: value.status, meta: value });
      if (!quiet) report(file, `Estado de «${file.name}»: ${fileStatusLabels[value.status]}.`);
    } catch (cause) {
      if (!quiet) fail(cause, "No fue posible consultar el archivo.", file.id);
    }
  }

  async function download(file: TrackedFile) {
    setError("");
    setFailure(null);
    try {
      const response = await request(
        `/api/files/${file.id}/download`,
        { method: "POST", headers, body: form({ purpose: "Consulta del archivo cargado" }) },
        "No fue posible descargar.",
      );
      const { url, expiresAt } = downloadSessionSchema.parse(await response.json());
      // Hand the temporary URL to the browser and drop it: it is never rendered or kept.
      const link = document.createElement("a");
      link.href = url;
      link.rel = "noopener noreferrer";
      // A download in this tab would ask to discard the file waiting to be uploaded.
      if (dirty) link.target = "_blank";
      document.body.append(link);
      link.click();
      link.remove();
      report(
        file,
        `Descarga temporal autorizada para «${file.name}» (vence a las ${new Date(expiresAt).toLocaleTimeString("es-MX")}).`,
      );
    } catch (cause) {
      fail(cause, "No fue posible descargar.", file.id);
      // The file may have changed state since it was listed (e.g. purged): show the current one.
      if (toFailure(cause, "").kind === "conflict") void refresh(file, true);
    }
  }

  const uploadReason =
    resources.length === 0
      ? "No hay una sucursal o máquina autorizada para vincular archivos."
      : !uploadBlocked
        ? undefined
        : access.online
          ? `${access.blockedText} Las descargas de archivos aprobados siguen disponibles.`
          : "Necesitas conexión para subir archivos.";
  const uploadArea = (
    <>
      {resources.length === 0 ? (
        <ServiceState
          kind="empty"
          title="Sin recursos para vincular archivos"
          message="Abre esta pantalla desde una sucursal o máquina autorizada para subir evidencias o documentos."
        />
      ) : canUpload ? (
        <form
          onSubmit={(event) => void upload(event)}
          className="file-form"
          aria-label="Subir archivo privado"
          aria-describedby={uploadBlocked ? "file-blocked" : undefined}
        >
          {uploadBlocked && (
            <p id="file-blocked" className="write-blocked">
              {access.online
                ? `${access.blockedText} Las descargas de archivos aprobados siguen disponibles.`
                : "Necesitas conexión para subir archivos."}
            </p>
          )}
          {enhancedControls ? (
            <>
              <Select
                label="Vincular a"
                id="file-resource"
                value={resourceIndex}
                disabled={!hydrated || busy || uploadBlocked}
                options={resources.map((option, index) => ({
                  value: String(index),
                  label: option.label,
                }))}
                onChange={(event) => {
                  const next = Number(event.target.value);
                  setResourceIndex(next);
                  setPurpose(
                    (Object.keys(FILE_UPLOAD_PURPOSES) as FileUploadPurpose[]).find(
                      (key) =>
                        (!fixedPurpose || key === fixedPurpose) &&
                        (FILE_UPLOAD_PURPOSES[key].entityTypes as readonly string[]).includes(
                          resources[next]?.type ?? "",
                        ),
                    ) ?? "",
                  );
                }}
              />
              {!fixedPurpose && (
                <Select
                  label="Propósito"
                  id="file-purpose"
                  value={purpose}
                  disabled={!hydrated || busy || uploadBlocked}
                  options={purposes.map((key) => ({
                    value: key,
                    label: FILE_UPLOAD_PURPOSES[key].label,
                  }))}
                  onChange={(event) => setPurpose(event.target.value as FileUploadPurpose)}
                />
              )}
              {!selectedFile && (
                <FilePicker
                  key={files.length}
                  inputRef={input}
                  photo={fixedPurpose === "machine_photo"}
                  disabled={!hydrated || busy || uploadBlocked}
                  accept={policy?.mediaTypes.join(",")}
                  describedBy="file-rules"
                  file={draft}
                  onFile={panels ? setDraft : undefined}
                />
              )}
            </>
          ) : (
            <>
              <div className="file-field">
                <label htmlFor="file-resource">Vincular a</label>
                <select
                  id="file-resource"
                  value={resourceIndex}
                  disabled={!hydrated || busy || uploadBlocked}
                  onChange={(event) => {
                    const next = Number(event.target.value);
                    setResourceIndex(next);
                    const type = resources[next]?.type;
                    setPurpose(
                      (Object.keys(FILE_UPLOAD_PURPOSES) as FileUploadPurpose[]).find((key) =>
                        (FILE_UPLOAD_PURPOSES[key].entityTypes as readonly string[]).includes(
                          type ?? "",
                        ),
                      ) ?? "",
                    );
                  }}
                >
                  {resources.map((option, index) => (
                    <option key={`${option.type}:${option.id}`} value={index}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="file-field">
                <label htmlFor="file-purpose">Propósito</label>
                <select
                  id="file-purpose"
                  value={purpose}
                  disabled={!hydrated || busy || uploadBlocked}
                  onChange={(event) => setPurpose(event.target.value as FileUploadPurpose)}
                >
                  {purposes.map((key) => (
                    <option key={key} value={key}>
                      {FILE_UPLOAD_PURPOSES[key].label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="file-field" hidden={!!selectedFile}>
                <label htmlFor="file-input">Archivo a subir</label>
                <input
                  id="file-input"
                  ref={input}
                  type="file"
                  disabled={!hydrated || busy || uploadBlocked}
                  accept={policy?.mediaTypes.join(",")}
                  aria-describedby="file-rules"
                />
              </div>
            </>
          )}
          <p id="file-rules" className="file-hint">
            {policy
              ? `Formatos: ${policy.mediaTypes.map((type) => type.split("/")[1]!.toUpperCase()).join(", ")} · Máximo ${formatSize(policy.maxSizeBytes)}. El archivo se sube directo al almacenamiento privado y queda en cuarentena hasta su verificación.`
              : "Selecciona un propósito."}
          </p>
          <Button
            icon="upload"
            variant="primary"
            type="submit"
            // In the modal panel the button keeps focus while it works.
            disabled={!hydrated || (busy && !panels) || uploadBlocked}
            loading={busy && panels}
          >
            {phase === "idle" ? "Subir archivo" : "Subiendo…"}
          </Button>
        </form>
      ) : null}
      <LiveRegion as="div" className="file-progress">
        {phase !== "idle" ? (
          <>
            {phase === "authorizing" && "Autorizando la carga…"}
            {phase === "uploading" && (
              <>
                Subiendo al almacenamiento privado…{" "}
                <progress max={100} value={progress} aria-label="Progreso de carga">
                  {progress}%
                </progress>{" "}
                {progress}%
              </>
            )}
            {phase === "confirming" && "Confirmando la carga…"}
          </>
        ) : null}
      </LiveRegion>
      <LiveRegion role="alert" className="file-error">
        {error}
      </LiveRegion>
      {failure && (
        <ServiceState
          kind={failure.kind}
          message={failure.message}
          correlationId={failure.correlationId}
        />
      )}
      <LiveRegion role="status" className="file-notice">
        {notice}
      </LiveRegion>
    </>
  );
  return (
    <div
      data-panel={(panels && openFile !== undefined) || undefined}
      className={`file-workspace${enhancedControls ? ` file-workspace--enhanced${!canUpload ? " file-workspace--reading" : ""}` : ""}`}
      aria-busy={!hydrated || undefined}
    >
      {!panels && <div className="file-panel">{uploadArea}</div>}
      <section aria-labelledby="file-list-title" className="file-list">
        <div className={panels ? "file-list-heading" : undefined}>
          <h2 id="file-list-title" tabIndex={-1}>
            {enhancedControls && !fixedPurpose ? "Archivos de la cuenta" : "Archivos cargados"}
          </h2>
          {panels && canUpload && (
            <Button
              ref={trigger}
              icon="upload"
              disabled={!hydrated}
              disabledReason={uploadReason}
              onClick={() => {
                setError("");
                setFailure(null);
                setNotice("");
                setPanel("upload");
              }}
            >
              Subir archivo
            </Button>
          )}
        </div>
        {panels && <FileFilters disabled={!hydrated} value={filters} onChange={changeFilters} />}
        {listBusy && !cursor && <ServiceState kind="loading" title="Consultando archivos…" />}
        {listError && (
          <ServiceState
            kind={listError.kind}
            message={listError.message}
            correlationId={listError.correlationId}
            onRetry={() => void loadFiles()}
            retrying={listBusy}
          />
        )}
        {files.length > 0 ? (
          <FileTable
            caption={
              enhancedControls && !fixedPurpose ? "Documentos y evidencias de la cuenta" : undefined
            }
            files={files}
            openId={initialFile?.id}
            disabled={!access.online}
            onRefresh={(target) => void refresh(target)}
            onDownload={(target) => void download(target)}
            timeZone={timeZone}
            panel={
              panels ? { openId, onOpen: (fileId) => setPanel({ fileId }), feedback } : undefined
            }
          />
        ) : (
          !listError &&
          !listBusy && (
            <p className="file-hint">
              {filtered
                ? "No hay archivos que coincidan con estos filtros."
                : enhancedControls && !fixedPurpose
                  ? "No hay archivos disponibles en tu alcance. Aquí aparecerán los documentos y evidencias de la cuenta."
                  : "Aún no has cargado archivos en esta sesión. Cada archivo aparecerá aquí con su estado de verificación y sus versiones descargables."}
            </p>
          )
        )}
        {cursor && !listError && (
          <Button
            variant="secondary"
            icon="chevron-down"
            disabled={listBusy || !access.online}
            onClick={() => void loadFiles()}
          >
            {listBusy ? "Cargando archivos…" : "Ver más archivos"}
          </Button>
        )}
        {panels && <LiveRegion className="file-hint">{listNotice}</LiveRegion>}
      </section>
      {/* After hydration, so a linked file opens directly in the right mode for the screen. */}
      {panels && hydrated && openFile && (
        <div className="file-detail-column">
          <Panel
            key={openFile.id}
            mode="consulta"
            open
            onClose={closeDetails}
            title={openFile.name}
            closeLabel="Cerrar detalles"
          >
            <FilePanelDetails
              file={openFile}
              disabled={!access.online}
              onRefresh={(target) => void refresh(target)}
              onDownload={(target) => void download(target)}
              timeZone={timeZone}
              feedback={feedback[openFile.id]}
            />
          </Panel>
        </div>
      )}
      {panels && (
        <Panel
          mode="tarea"
          open={panel === "upload"}
          onClose={() => setPanel(null)}
          dismissible={!busy}
          title="Subir archivo privado"
          description={
            busy
              ? "No puedes cerrar este panel hasta que la carga se confirme."
              : "Puedes cerrar este panel sin esperar la verificación antivirus."
          }
          className="file-upload-panel"
        >
          {uploadArea}
        </Panel>
      )}
    </div>
  );
}
