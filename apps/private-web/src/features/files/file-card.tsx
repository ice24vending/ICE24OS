import type { FileObject, FileStatus } from "@ice24/contracts";
import { Button, LiveRegion, StatusTag, Table } from "@ice24/ui";
import { TechnicalDetails } from "../../components/technical-details";
import {
  ACCESS_LABELS,
  canChange,
  fileStatusLabels,
  fileTypeLabel,
  formatSize,
  resourceLabel,
  verdictOf,
  versionsOf,
} from "./model";
import { formatOperationalDate } from "../shared/operational-time";
import { timeZoneLabel } from "../profile/model";

export interface TrackedFile {
  id: string;
  name: string;
  status: FileStatus;
  jobId: string | null;
  /** Metadata from FIL-003 once consulted; never contains storage locations. */
  meta?: FileObject | undefined;
}

/** Result of the last action on one file, shown next to that file. */
export interface FileFeedback {
  readonly text: string;
  readonly failed: boolean;
}

const utc = (value: string) =>
  new Intl.DateTimeFormat("es-MX", {
    dateStyle: "short",
    timeStyle: "short",
    hour12: false,
    timeZone: "UTC",
  }).format(new Date(value)) + " UTC";

export const fileDetailId = (id: string) => `file-detail-${id}`;

function FileDetails({
  file,
  open,
  timeZone,
}: {
  file: TrackedFile;
  open: boolean;
  timeZone: string | undefined;
}) {
  return (
    <details className="file-details" open={open}>
      <summary>
        Detalles<span className="ids-visually-hidden"> de {file.name}</span>
      </summary>
      <p className="file-hint">{verdictOf(file.status).explanation}</p>
      {file.meta && (
        <dl className="file-meta">
          <div>
            <dt>Tamaño</dt>
            <dd>{formatSize(file.meta.sizeBytes)}</dd>
          </div>
          <div>
            <dt>Cargado</dt>
            <dd>
              <time dateTime={file.meta.audit.createdAt}>
                {timeZone
                  ? `${formatOperationalDate(file.meta.audit.createdAt, timeZone)} · ${timeZoneLabel(timeZone)}`
                  : utc(file.meta.audit.createdAt)}
              </time>
            </dd>
          </div>
          {timeZone && (
            <div>
              <dt>Cargado (UTC, soporte)</dt>
              <dd>{utc(file.meta.audit.createdAt)}</dd>
            </div>
          )}
          <div>
            <dt>Identificador del recurso</dt>
            <dd className="file-hash">{file.meta.relatedResource.id}</dd>
          </div>
          {file.meta.sha256 && (
            <div>
              <dt>Huella SHA-256</dt>
              <dd className="file-hash">{file.meta.sha256}</dd>
            </div>
          )}
        </dl>
      )}
      <FileVersions file={file} />
    </details>
  );
}

function FileVersions({ file }: { file: TrackedFile }) {
  const versionsId = `file-${file.id}-versions`;
  return (
    <section aria-labelledby={versionsId} className="file-versions">
      <h3 id={versionsId}>Versiones de «{file.name}»</h3>
      <ul>
        {versionsOf(file.status).map((version) => (
          <li key={version.name}>
            <strong>{version.label}</strong>
            <span>{version.available ? "Disponible" : "No disponible"}</span>
            <small>{version.note}</small>
          </li>
        ))}
      </ul>
    </section>
  );
}

const FeedbackRegion = ({ value }: { value: FileFeedback | undefined }) => (
  <LiveRegion className={value?.failed ? "file-feedback file-error" : "file-feedback"}>
    {value?.text}
  </LiveRegion>
);

const CheckButton = ({ file, disabled, onRefresh }: ActionProps) => (
  <Button icon="refresh" variant="secondary" disabled={disabled} onClick={() => onRefresh(file)}>
    Consultar estado<span className="ids-visually-hidden"> de {file.name}</span>
  </Button>
);
const DownloadButton = ({ file, disabled, onDownload }: ActionProps) => (
  <Button
    icon="download"
    variant="secondary"
    disabled={disabled || file.status !== "available"}
    onClick={() => onDownload(file)}
  >
    Descargar<span className="ids-visually-hidden"> {file.name}</span>
  </Button>
);
interface ActionProps {
  file: TrackedFile;
  disabled: boolean;
  onRefresh: (file: TrackedFile) => void;
  onDownload: (file: TrackedFile) => void;
}

/** Content of the «Detalles» panel of Archivos (UXD-24). */
export function FilePanelDetails({
  timeZone,
  feedback,
  ...actions
}: ActionProps & { timeZone: string | undefined; feedback: FileFeedback | undefined }) {
  const { file } = actions;
  const verdict = verdictOf(file.status);
  return (
    <div className="file-panel-details">
      <p>
        <StatusTag tone={verdict.tone} dimension="Verificación antimalware">
          {verdict.label}
        </StatusTag>
      </p>
      <p className="file-hint">{verdict.explanation}</p>
      <div className="file-actions">
        {/* Always available here: a final state can still be confirmed on request. */}
        <CheckButton {...actions} />
        {file.status === "available" && <DownloadButton {...actions} />}
      </div>
      <FeedbackRegion value={feedback} />
      <dl className="file-meta">
        <div>
          <dt>Estado</dt>
          <dd>{fileStatusLabels[file.status]}</dd>
        </div>
        {file.meta && (
          <>
            <div>
              <dt>Vinculado a</dt>
              <dd>{resourceLabel(file.meta)}</dd>
            </div>
            <div>
              <dt>Tamaño</dt>
              <dd>{formatSize(file.meta.sizeBytes)}</dd>
            </div>
            <div>
              <dt>Cargado</dt>
              <dd>
                <time dateTime={file.meta.audit.createdAt}>
                  {timeZone
                    ? `${formatOperationalDate(file.meta.audit.createdAt, timeZone)} (${timeZoneLabel(timeZone)})`
                    : utc(file.meta.audit.createdAt)}
                </time>
              </dd>
            </div>
          </>
        )}
      </dl>
      <FileVersions file={file} />
      <TechnicalDetails
        items={[
          { label: "Identificador del archivo", value: file.id },
          ...(file.meta
            ? [
                { label: "Identificador del recurso", value: file.meta.relatedResource.id },
                { label: "Cargado (UTC, soporte)", value: file.meta.audit.createdAt },
                {
                  label: "Huella SHA-256",
                  value: file.meta.sha256 ?? null,
                  fallback: "No disponible",
                },
              ]
            : []),
        ]}
      />
    </div>
  );
}

/**
 * Private files of the session: status, antimalware verdict, downloadable versions (FIL-004) and
 * actions. Downloads always request a new temporary URL; no URL is ever rendered or stored.
 */
export function FileTable({
  files,
  openId,
  disabled,
  onRefresh,
  onDownload,
  caption = "Archivos cargados en esta sesión",
  timeZone,
  panel,
}: {
  files: TrackedFile[];
  /** File opened from a link (job, alert or audit): its details start expanded. */
  openId?: string | undefined;
  disabled: boolean;
  onRefresh: (file: TrackedFile) => void;
  onDownload: (file: TrackedFile) => void;
  caption?: string | undefined;
  /** Account zone for upload dates; without it dates stay explicitly UTC. */
  timeZone?: string | undefined;
  /** Archivos only: details open in a side panel and each row shows its own result. */
  panel?:
    | {
        openId: string | null;
        onOpen: (id: string) => void;
        feedback: Readonly<Record<string, FileFeedback>>;
      }
    | undefined;
}) {
  return (
    <Table
      caption={caption}
      scrollable={!!panel}
      rowDetailAction={!!panel}
      captionHidden
      rows={files}
      getRowId={(file) => file.id}
      getRowLabel={(file) => file.name}
      columns={[
        {
          id: "name",
          header: "Archivo",
          mobile: "title",
          cell: (file) => (
            <>
              <span className="file-name">{file.name}</span>
              {file.meta && <span className="file-type">{fileTypeLabel(file.meta)}</span>}
              {!panel && <FileDetails file={file} open={file.id === openId} timeZone={timeZone} />}
            </>
          ),
        },
        {
          id: "resource",
          header: "Vinculado a",
          cell: (file) => (file.meta ? resourceLabel(file.meta) : "—"),
        },
        {
          id: "access",
          header: "Acceso",
          cell: (file) => (file.meta ? ACCESS_LABELS[file.meta.visibility] : "—"),
        },
        {
          id: "verdict",
          header: "Estado y verificación",
          cell: (file) => {
            const verdict = verdictOf(file.status);
            return (
              <>
                <StatusTag
                  {...(panel ? { family: "status" as const } : {})}
                  tone={verdict.tone}
                  dimension="Verificación antimalware"
                >
                  {verdict.label}
                </StatusTag>
                {(!panel || fileStatusLabels[file.status] !== verdict.label) && (
                  <span className="file-type">{fileStatusLabels[file.status]}</span>
                )}
              </>
            );
          },
        },
      ]}
      rowActions={(file) => {
        const actions = { file, disabled, onRefresh, onDownload };
        if (!panel)
          return (
            <span className="file-actions">
              <CheckButton {...actions} />
              <DownloadButton {...actions} />
            </span>
          );
        return (
          <div className="file-row-actions">
            <Button
              id={fileDetailId(file.id)}
              data-row-detail=""
              variant="tertiary"
              icon="chevron-right"
              iconPosition="end"
              aria-expanded={panel.openId === file.id}
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                panel.onOpen(file.id);
              }}
            >
              Ver detalles<span className="ids-visually-hidden"> de {file.name}</span>
            </Button>
            {/* Without metadata the status is this screen's own: let the person confirm it. */}
            {file.status !== "available" && (canChange(file.status) || !file.meta) && (
              <CheckButton {...actions} />
            )}
            {file.status === "available" && <DownloadButton {...actions} />}
            {/* One announcement: the open panel shows the result of its own file. */}
            <FeedbackRegion
              value={panel.openId === file.id ? undefined : panel.feedback[file.id]}
            />
          </div>
        );
      }}
    />
  );
}
