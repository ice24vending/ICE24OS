"use client";
import { LiveRegion, PageWidth } from "@ice24/ui";
import { useCallback, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  Button,
  Breadcrumbs,
  Icon,
  ButtonLink,
  Comparator,
  EvidenceReading,
  EvidenceLot,
} from "@ice24/ui";
import {
  workOrderSchema,
  type WorkOrder,
  type WorkOrderExecution,
  type WorkOrderExecutionDetail,
  type ExecutionEvidence,
} from "@ice24/contracts";
import { assessWorkOrderExecution } from "@ice24/domain";
import { useAccountAccess } from "../account-shell/access-provider";
import { useUnsavedChanges } from "../context/unsaved-changes";
import { request, toFailure } from "../../components/system-state/failure";
import { useRestoreFocus } from "../../components/use-restore-focus";
import { ExecutionSignature, type SignatureFile } from "./execution-signature";
import { DictationButton, DictationNotice } from "./dictation";
import { EvidencePhoto } from "./evidence-photo";
import { DownloadOrder } from "../sync/download-order";
import { withOrigin } from "../navigation/deep-links";
import { GuidedExecutionSection } from "./guided-execution-section";
import { executionSections, executionSectionText } from "./execution-guide";

const noChanges = () => () => undefined;
const clientReady = () => true;
const serverReady = () => false;
const empty: WorkOrderExecution = {
  checklist: [],
  fields: {},
  diagnosis: "",
  activitiesPerformed: "",
  parts: [],
  tests: "",
  recommendation: "",
  evidence: [],
  result: "conforming",
  followup: "",
};
const textFields = [
  { key: "diagnosis", label: "Diagnóstico" },
  { key: "activitiesPerformed", label: "Actividades realizadas" },
  { key: "tests", label: "Pruebas realizadas" },
  { key: "recommendation", label: "Recomendación" },
] as const;
const formatTime = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Mexico_City",
  }).format(new Date(iso));

function describeValue(
  key: "checklist" | "fields" | "parts" | "evidence" | "result" | "followup",
  value: WorkOrderExecution,
  order: WorkOrder,
): string {
  if (key === "checklist")
    return (
      value.checklist
        .map((code) => order.definition.checklist.find((step) => step.code === code)?.label ?? code)
        .join("; ") || "Sin pasos completados"
    );
  if (key === "fields")
    return (
      Object.entries(value.fields)
        .map(
          ([code, item]) =>
            `${"fields" in order.definition ? (order.definition.fields.find((field) => field.code === code)?.label ?? code) : code}: ${typeof item === "boolean" ? (item ? "Sí" : "No") : item}`,
        )
        .join("; ") || "Sin campos adicionales"
    );
  if (key === "parts")
    return (
      value.parts
        .map(
          (part) =>
            `${part.name}: ${part.quantity} ${part.unit}${part.lot ? ` · Lote ${part.lot}` : ""}${part.installed ? " · Se instaló en el equipo" : ""}`,
        )
        .join("; ") || "Sin refacciones"
    );
  if (key === "evidence")
    return (
      value.evidence
        .map((item) => {
          const label =
            order.definition.evidenceRules.requirements?.find(
              (r) => r.code === item.requirementCode,
            )?.label ?? "Foto de evidencia";
          return `${label}: ${item.type === "photo" ? "archivo adjunto" : item.type === "reading" ? `${item.value} ${item.unit}` : item.type === "signature" ? `Recibió ${item.name}${item.jobTitle ? " · " + item.jobTitle : ""}${item.fileId ? " · Firma dibujada adjunta" : ""}` : item.value}`;
        })
        .join("; ") || "Sin evidencia"
    );
  if (key === "result")
    return {
      conforming: "Conforme",
      observations: "Con observaciones",
      nonconforming: "No conforme",
    }[value.result];
  return value.followup || "Sin seguimiento";
}

function LocalPhotoSlot({
  renderPhoto,
  code,
  label,
  onVerified,
  evidence,
}: {
  renderPhoto: (
    code: string,
    label: string,
    onVerified: (e: ExecutionEvidence) => void,
    evidence: ExecutionEvidence[],
  ) => ReactNode;
  code: string;
  label: string;
  onVerified: (e: ExecutionEvidence) => void;
  evidence: ExecutionEvidence[];
}) {
  return renderPhoto(code, label, onVerified, evidence);
}
export function ExecutionScreen({
  order: initialOrder,
  detail,
  mode,
  contextId,
  csrfToken,
  local,
  returnHref,
  backLink,
}: {
  order: WorkOrder;
  detail: WorkOrderExecutionDetail;
  mode: "execute" | "close" | "review";
  contextId: string;
  csrfToken: string;
  returnHref?: string;
  backLink?: ReactNode;
  local?: {
    blocked: boolean;
    onChange: (data: WorkOrderExecution) => void;
    onClose: (data: WorkOrderExecution) => Promise<void>;
    onReview: () => void;
    onSave: () => Promise<void>;
    saveStatus: string;
    photoPending: boolean;
    persistSignature: (file: File) => Promise<SignatureFile>;
    signaturePreview: (id: string) => ReactNode;
    onEditField: (field: string) => void;
    renderPhoto: (
      code: string,
      label: string,
      onVerified: (e: ExecutionEvidence) => void,
      evidence: ExecutionEvidence[],
    ) => ReactNode;
  };
}) {
  const access = useAccountAccess();
  const orderReturn = returnHref ?? `/maintenance/work-orders/${initialOrder.id}`;
  const executionHref = (mode: string) =>
    withOrigin(`/maintenance/work-orders/${initialOrder.id}/${mode}`, orderReturn);
  const hydrated = useSyncExternalStore(noChanges, clientReady, serverReady);
  const latest = detail.revisions[0]?.execution ?? {
    ...empty,
    ...(initialOrder.definition.executionGuide
      ? {
          guided: {
            version: 1 as const,
            diagnosis: [],
            activitiesPerformed: [],
            tests: [],
            recommendation: [],
          },
        }
      : {}),
  };
  const [order, setOrder] = useState(initialOrder);
  const [data, setData] = useState<WorkOrderExecution>(latest);
  const currentData = useRef(data);
  const [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const [pendingPhotos, setPendingPhotos] = useState<Record<string, boolean>>({});
  const reportPending = useCallback((code: string, pending: boolean) => {
    setPendingPhotos((current) => ({ ...current, [code]: pending }));
  }, []);
  const [reason, setReason] = useState("");
  const [reviewAction, setReviewAction] = useState(
    detail.canReview ? "review" : "request_correction",
  );
  const [done, setDone] = useState(false);
  const rememberFocus = useRestoreFocus(busy);
  const [comparisonId, setComparisonId] = useState(
    detail.revisions.find((r) => r.kind === "closure")?.id ?? detail.revisions.at(-1)?.id ?? "",
  );
  const comparison = detail.revisions.find((r) => r.id === comparisonId);
  const attempt = useRef<{ payload: string; key: string } | null>(null);
  const feedback = useRef<HTMLParagraphElement>(null);
  const evidencePending = Object.values(pendingPhotos).some(Boolean) || !!local?.photoPending;
  useUnsavedChanges(dirty || evidencePending);
  const editing = mode === "execute" || (mode === "review" && reviewAction === "correct");
  const authorized =
    mode === "review" ? detail.canReview || detail.canRequestCorrection : detail.canExecute;
  const blocked =
    !hydrated ||
    busy ||
    done ||
    !access.canWrite ||
    (!local && !access.online) ||
    !authorized ||
    !!local?.blocked;
  const assessment = assessWorkOrderExecution(order.definition, data);
  if (mode === "close") {
    for (const item of detail.missing)
      if (
        !assessment.missing.some(
          (existing) => existing.field === item.field && existing.message === item.message,
        )
      )
        assessment.missing.push(item);
    assessment.complete = assessment.missing.length === 0;
  }
  const sectionMissing = (field: string) =>
    assessment.missing.some(
      (item) =>
        item.field === field ||
        item.field === `guided-${field}` ||
        (field === "activitiesPerformed" && item.field.startsWith("checklist")) ||
        (field === "tests" &&
          (item.field.startsWith("field-") || item.field.startsWith("evidence"))) ||
        (field === "recommendation" && ["result", "followup"].includes(item.field)),
    );
  const completedSections = executionSections.filter(
    (section) => !sectionMissing(section.key),
  ).length;
  const update = (patch: Partial<WorkOrderExecution>) => {
    currentData.current = { ...currentData.current, ...patch };
    setData(currentData.current);
    if (local) local.onChange(currentData.current);
    setDirty(!local);
  };
  const updatePart = (index: number, patch: Partial<WorkOrderExecution["parts"][number]>) =>
    update({ parts: data.parts.map((part, i) => (i === index ? { ...part, ...patch } : part)) });
  const approved = detail.reviews.some(
    (r) => r.action === "review" && r.revisionId === detail.revisions[0]?.id,
  );
  const pending =
    data.parts.some((p) => p.installed) &&
    (done && mode === "review"
      ? reviewAction === "correct" || (reviewAction === "request_correction" && !approved)
      : !approved) &&
    order.state !== "cancelled" &&
    !(mode === "review" && order.state === "in_progress");
  const canDictate = editing && !blocked;
  const dictation = (field: (typeof textFields)[number]["key"] | "followup") =>
    canDictate && (
      <DictationButton
        label={textFields.find((f) => f.key === field)?.label ?? "Seguimiento"}
        value={data[field]}
        limit={field === "followup" ? 4000 : 8000}
        onChange={(text) => update({ [field]: text })}
      />
    );
  function evidence(value: ExecutionEvidence, append = false) {
    update({
      evidence: [
        ...(append
          ? currentData.current.evidence
          : currentData.current.evidence.filter(
              (e) => e.requirementCode !== value.requirementCode,
            )),
        value,
      ],
    });
  }
  async function send(kind: "execution" | "transitions" | "reviews", value: unknown) {
    if (blocked) return;
    rememberFocus();
    if (local) {
      setBusy(true);
      try {
        await local.onClose(data);
        setDone(true);
        setMessage(
          "Cierre guardado en este dispositivo. Pendiente de sincronizar y verificar evidencias.",
        );
      } catch (error) {
        setMessage(
          error instanceof Error ? error.message : "No fue posible guardar el cierre local.",
        );
      } finally {
        setBusy(false);
      }
      return;
    }
    const payload = JSON.stringify({ kind, value, version: order.rowVersion });
    if (attempt.current?.payload !== payload)
      attempt.current = { payload, key: crypto.randomUUID() };
    const form = new FormData();
    form.set("data", JSON.stringify(value));
    form.set("csrfToken", csrfToken);
    form.set("key", attempt.current.key);
    form.set("version", String(order.rowVersion));
    setBusy(true);
    setMessage("");
    try {
      const response = await request(
        `/api/work-orders/${order.id}/${kind}`,
        { method: "POST", headers: { "x-ice24-workspace-context": contextId }, body: form },
        "No fue posible guardar. Conservamos los datos del formulario.",
      );
      setOrder(workOrderSchema.parse(await response.json()));
      setDirty(false);
      attempt.current = null;
      // The actions go away once done: focus the still-empty region first, so the live text is
      // read once instead of twice (SR-03); with the form still there, focus stays put.
      if (kind !== "execution") {
        feedback.current?.focus({ preventScroll: true });
        // Keep the outcome and progress below the measured shell header after actions disappear.
        // Default focus scrolling can leave a progress link partly hidden under that header.
        feedback.current?.closest("main")?.scrollIntoView({ block: "start" });
      }
      setMessage(
        kind === "execution"
          ? "Borrador guardado en el servidor."
          : "Operación registrada. El historial anterior se conserva.",
      );
      if (kind !== "execution") setDone(true);
    } catch (cause) {
      setMessage(
        toFailure(cause, "No fue posible guardar. Reintenta con los mismos datos.").message,
      );
    } finally {
      setBusy(false);
    }
  }
  const requirements = order.definition.evidenceRules.requirements ?? [];
  const actorLabel = (id: string) => (id === order.assigneeId ? (order.assigneeName ?? id) : id);
  const photos = requirements.filter((r) => r.type.endsWith("_photo"));
  if (!requirements.length && order.definition.evidenceRules.required)
    photos.push({
      code: "legacy",
      label: "Fotos de evidencia",
      type: "before_photo",
      required: true,
      minimum: order.definition.evidenceRules.minimumFiles,
    });
  return (
    <PageWidth
      as="main"
      id={!local ? "main-content" : undefined}
      variant="reading"
      className="ticket-page execution-page"
      aria-busy={!hydrated || undefined}
      data-page-ready={String(hydrated)}
      data-page-breadcrumbs={!local ? "true" : undefined}
    >
      {!local && (
        <div className="ids-layout">
          <Breadcrumbs
            className="ids-detail-layout__crumbs--with-back"
            items={[
              { label: "Mantenimiento", href: "/maintenance" },
              { label: "Órdenes", href: "/maintenance/work-orders" },
              { label: order.folio, href: orderReturn },
              {
                label: mode === "execute" ? "Ejecución" : mode === "close" ? "Cierre" : "Revisión",
              },
            ]}
          />
          {backLink ?? (
            <ButtonLink icon="chevron-left" variant="tertiary" href={orderReturn}>
              Volver a la orden
            </ButtonLink>
          )}
        </div>
      )}
      {local && (
        <ButtonLink
          icon="chevron-left"
          variant="tertiary"
          href={`/offline-work.html?order=${order.id}`}
        >
          Volver a la orden
        </ButtonLink>
      )}
      <h1>
        {mode === "execute"
          ? "Ejecutar orden"
          : mode === "close"
            ? "Revisar y cerrar"
            : "Revisión de la ejecución"}
      </h1>
      <p>
        {order.folio} · {order.machineCode} · Definición v{order.templateVersion}
      </p>
      <p>{order.definition.name}</p>
      <nav className="execution-progress" aria-label="Apartados de ejecución">
        <p>
          <strong>{completedSections} de 4 apartados completos</strong>
        </p>
        <ol>
          {executionSections.map((section) => (
            <li key={section.key}>
              <a href={`#section-${section.key}`}>
                <Icon name={sectionMissing(section.key) ? "clock" : "check-circle"} size={16} />
                {section.key === "activitiesPerformed"
                  ? "Actividades"
                  : section.key === "tests"
                    ? "Pruebas"
                    : section.label}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      {!data.guided && (
        <p>
          Esta captura conserva sus campos de texto originales. Confirma los pasos y las evidencias
          de esta versión.
        </p>
      )}
      <p role={local ? undefined : "status"} className="execution-save-state">
        {local
          ? local.saveStatus || "Borrador en este dispositivo. Guarda antes de salir."
          : !access.online
            ? "Sin conexión. Los cambios de este formulario aún no están guardados. Usa la orden descargada para trabajar sin conexión."
            : dirty
              ? "Cambios sin guardar. Guarda el borrador para conservarlos."
              : "Con conexión. Los borradores se guardan en el servidor."}
      </p>
      {!local && mode === "execute" && (
        <DownloadOrder order={order} contextId={contextId} csrfToken={csrfToken} />
      )}
      <LiveRegion id="execution-readonly" role="status">
        {!authorized ? (
          <> Puedes consultar la ejecución. No tienes autorización para modificarla. </>
        ) : null}
      </LiveRegion>
      <LiveRegion role="status">
        {!access.canWrite ? <> La cuenta está en modo lectura. </> : null}
      </LiveRegion>
      <LiveRegion role="status" ref={feedback} tabIndex={-1} data-announcement="execution-action">
        {message}
      </LiveRegion>
      {pending && (
        <p role="status">
          <strong>Instalación pendiente de revisión</strong>
        </p>
      )}
      {mode === "review" && authorized && access.canWrite && (
        <section className="execution-panel">
          <h2>Acción de revisión</h2>
          <label htmlFor="review-action">Acción</label>
          <select
            id="review-action"
            value={reviewAction}
            disabled={blocked || evidencePending}
            onChange={(e) => setReviewAction(e.target.value)}
          >
            {detail.canReview && (
              <>
                <option value="review">Registrar revisión</option>
                <option value="correct" disabled={order.state === "corrected"}>
                  Corregir con una nueva versión
                </option>
                {order.state === "completed" && <option value="cancel">Anular</option>}
                {detail.canReopen && <option value="reopen">Reabrir</option>}
              </>
            )}
            {detail.canRequestCorrection && (
              <option value="request_correction">Solicitar corrección</option>
            )}
          </select>
          {!detail.canReopen && <p>La reapertura no está disponible para esta orden.</p>}
          <label htmlFor="review-reason">
            Motivo obligatorio
            <textarea
              id="review-reason"
              value={reason}
              minLength={5}
              maxLength={1000}
              onChange={(e) => {
                setReason(e.target.value);
                setDirty(true);
              }}
              disabled={blocked}
            />
          </label>
        </section>
      )}
      <fieldset
        disabled={!editing || blocked}
        className="execution-panel"
        aria-describedby={!authorized ? "execution-readonly" : undefined}
      >
        <legend>Registro de ejecución</legend>
        {canDictate && <DictationNotice />}
        <GuidedExecutionSection
          field="diagnosis"
          dictation={dictation("diagnosis")}
          data={data}
          definition={order.definition}
          onChange={update}
        ></GuidedExecutionSection>
        <GuidedExecutionSection
          field="activitiesPerformed"
          dictation={dictation("activitiesPerformed")}
          data={data}
          definition={order.definition}
          onChange={update}
        >
          <section id="checklist">
            <h3>Pasos del trabajo</h3>
            {order.definition.checklist.map((item) => (
              <label className="execution-check" key={item.code} htmlFor={`checklist-${item.code}`}>
                <input
                  id={`checklist-${item.code}`}
                  type="checkbox"
                  checked={data.checklist.includes(item.code)}
                  onChange={(e) =>
                    update({
                      checklist: e.target.checked
                        ? [...data.checklist, item.code]
                        : data.checklist.filter((x) => x !== item.code),
                    })
                  }
                />
                <span>
                  {item.label}
                  {item.required ? " *" : ""}
                </span>
              </label>
            ))}
          </section>
        </GuidedExecutionSection>
        <GuidedExecutionSection
          field="tests"
          dictation={dictation("tests")}
          data={data}
          definition={order.definition}
          onChange={update}
        >
          {("fields" in order.definition ? order.definition.fields : []).map((field) => (
            <label key={field.code} htmlFor={`field-${field.code}`}>
              {field.label}
              {field.required ? " *" : ""}
              <input
                id={`field-${field.code}`}
                type={
                  field.type === "boolean"
                    ? "checkbox"
                    : field.type === "number"
                      ? "number"
                      : field.type === "date"
                        ? "date"
                        : "text"
                }
                step={field.type === "number" ? "any" : undefined}
                {...(field.type === "boolean"
                  ? { checked: data.fields[field.code] === true }
                  : { value: String(data.fields[field.code] ?? "") })}
                onChange={(e) =>
                  update({
                    fields: {
                      ...data.fields,
                      [field.code]:
                        field.type === "boolean"
                          ? e.target.checked
                          : field.type === "number" && e.target.value !== ""
                            ? Number(e.target.value)
                            : e.target.value,
                    },
                  })
                }
              />
            </label>
          ))}
          {requirements
            .filter((r) => !r.type.endsWith("_photo"))
            .map((r) => {
              const entry = data.evidence.find((e) => e.requirementCode === r.code);
              const remove = () =>
                update({ evidence: data.evidence.filter((e) => e.requirementCode !== r.code) });
              return (
                <div key={r.code} id={`evidence-${r.code}`}>
                  {r.type === "reading" && (
                    <EvidenceReading
                      label={r.label}
                      unit={r.unit!}
                      minimum={r.minimumValue}
                      maximum={r.maximumValue}
                      value={entry?.type === "reading" ? entry.value : ""}
                      onChange={(value) =>
                        value === ""
                          ? remove()
                          : evidence({
                              type: "reading",
                              requirementCode: r.code,
                              value,
                              unit: r.unit!,
                            })
                      }
                    />
                  )}
                  {r.type === "lot" && (
                    <EvidenceLot
                      label={r.label}
                      value={entry?.type === "lot" ? entry.value : ""}
                      onChange={(value) =>
                        value === ""
                          ? remove()
                          : evidence({ type: "lot", requirementCode: r.code, value })
                      }
                    />
                  )}
                  {r.type === "signature" && (
                    <ExecutionSignature
                      code={r.code}
                      label={r.label}
                      value={entry?.type === "signature" ? entry : undefined}
                      disabled={!editing || blocked}
                      machineId={order.machineId}
                      contextId={contextId}
                      csrfToken={csrfToken}
                      onInvalidate={remove}
                      onChange={evidence}
                      onPending={reportPending}
                      persistLocal={local?.persistSignature}
                      preview={
                        entry?.type === "signature" &&
                        entry.fileId === entry.fileVersionId &&
                        entry.fileId
                          ? local?.signaturePreview(entry.fileId)
                          : null
                      }
                    />
                  )}
                </div>
              );
            })}
        </GuidedExecutionSection>
        <GuidedExecutionSection
          field="recommendation"
          dictation={dictation("recommendation")}
          data={data}
          definition={order.definition}
          onChange={update}
        ></GuidedExecutionSection>
        <section>
          <h2>Refacciones utilizadas</h2>
          {data.parts.map((part, index) => (
            <div className="execution-part" key={index}>
              {(["code", "name", "quantity", "unit", "lot"] as const).map((key, i) => (
                <label key={key}>
                  {["Código", "Nombre", "Cantidad", "Unidad", "Lote"][i]}
                  <input
                    type={key === "quantity" ? "number" : "text"}
                    min={key === "quantity" ? 0.001 : undefined}
                    step="any"
                    value={part[key]}
                    onChange={(e) =>
                      update({
                        parts: data.parts.map((p, n) =>
                          n === index
                            ? {
                                ...p,
                                [key]: key === "quantity" ? Number(e.target.value) : e.target.value,
                              }
                            : p,
                        ),
                      })
                    }
                  />
                </label>
              ))}
              <div className="execution-install">
                <label>
                  Componente del catálogo
                  <select
                    value={part.componentCatalogId ?? ""}
                    onChange={(e) =>
                      updatePart(index, {
                        componentCatalogId: e.target.value || undefined,
                        installed: false,
                      })
                    }
                  >
                    <option value="">Sin vincular</option>
                    {part.componentCatalogId &&
                      !detail.partCatalog?.some(
                        (entry) => entry.id === part.componentCatalogId,
                      ) && (
                        <option value={part.componentCatalogId}>{part.name} · No disponible</option>
                      )}
                    {detail.partCatalog?.map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {entry.name} · {entry.code} ·{" "}
                        {entry.scope === "OFFICIAL" ? "Oficial" : "Propio"}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="execution-check">
                  <input
                    type="checkbox"
                    disabled={!part.componentCatalogId}
                    checked={part.installed ?? false}
                    onChange={(e) => updatePart(index, { installed: e.target.checked })}
                  />
                  Se instaló en el equipo
                </label>
                {editing && !part.componentCatalogId && (
                  <small>
                    {local && !detail.partCatalog
                      ? "Esta descarga no incluye el catálogo. Puedes registrar el consumo sin vincular."
                      : "Vincula un componente para marcar la instalación."}
                  </small>
                )}
              </div>
              <Button
                icon="close"
                variant="tertiary"
                onClick={() => update({ parts: data.parts.filter((_, i) => i !== index) })}
              >
                Quitar refacción
              </Button>
            </div>
          ))}
          <Button
            variant="secondary"
            icon="plus"
            onClick={() =>
              update({
                parts: [...data.parts, { code: "", name: "", quantity: 1, unit: "pieza", lot: "" }],
              })
            }
          >
            Agregar refacción
          </Button>
        </section>
        <section id="evidence">
          <h2>Evidencia</h2>
          {photos.map((requirement) => (
            <p id={`evidence-${requirement.code}`} key={requirement.code}>
              {requirement.label}:{" "}
              {
                data.evidence.filter(
                  (item) => item.type === "photo" && item.requirementCode === requirement.code,
                ).length
              }{" "}
              de {requirement.minimum} fotos requeridas.
            </p>
          ))}
          {data.evidence
            .filter((e) => e.type === "photo")
            .map((e) => (
              <p key={e.fileId}>
                Foto adjunta ·{" "}
                {requirements.find((r) => r.code === e.requirementCode)?.label ?? "Evidencia"}{" "}
                <Button
                  variant="tertiary"
                  icon="close"
                  onClick={() => update({ evidence: data.evidence.filter((x) => x !== e) })}
                >
                  Quitar foto
                </Button>
              </p>
            ))}
        </section>
        <label htmlFor="result">
          Resultado
          <select
            id="result"
            value={data.result}
            onChange={(e) => update({ result: e.target.value as WorkOrderExecution["result"] })}
          >
            <option value="conforming">Conforme</option>
            <option value="observations">Con observaciones</option>
            <option value="nonconforming">No conforme</option>
          </select>
        </label>
        <label htmlFor="followup">
          Seguimiento{data.result !== "conforming" ? " *" : ""}
          <textarea
            id="followup"
            maxLength={4000}
            value={data.followup}
            onChange={(e) => update({ followup: e.target.value })}
          />
        </label>
        {dictation("followup")}
      </fieldset>
      {editing &&
        (mode === "review" ? detail.canReview : detail.canExecute) &&
        access.canWrite &&
        !done && (
          <section className="execution-panel">
            <h2>Adjuntar fotos</h2>
            <fieldset disabled={blocked} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
              <legend className="ids-visually-hidden">Captura de fotos de ejecución</legend>
              {photos.map((r) =>
                local ? (
                  <LocalPhotoSlot
                    key={r.code}
                    renderPhoto={local.renderPhoto}
                    evidence={data.evidence}
                    code={r.code}
                    label={`${r.label} · mínimo ${r.minimum}`}
                    onVerified={(e) => evidence(e, true)}
                  />
                ) : (
                  <EvidencePhoto
                    key={r.code}
                    code={r.code}
                    label={`${r.label} · mínimo ${r.minimum}`}
                    machineId={order.machineId}
                    contextId={contextId}
                    csrfToken={csrfToken}
                    onVerified={(e) => evidence(e, true)}
                    onPending={reportPending}
                  />
                ),
              )}
            </fieldset>
          </section>
        )}
      {assessment.missing.length > 0 && (
        <section
          id="execution-missing"
          className="execution-panel"
          aria-label="Requisitos pendientes"
        >
          <h2>Pendiente para cerrar</h2>
          <ul className="execution-requirements">
            {assessment.missing.map((item, i) => (
              <li key={`${item.field}-${i}`}>
                <a
                  href={
                    mode === "close" && !local
                      ? `${executionHref("execute")}#${item.field}`
                      : `#${item.field}`
                  }
                  onClick={
                    local
                      ? (event) => {
                          event.preventDefault();
                          local.onEditField(item.field);
                        }
                      : undefined
                  }
                >
                  <Icon name="clock" size={16} />
                  {item.message}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {mode === "review" && comparison && (
        <section className="execution-panel">
          <label>
            Versión para comparar
            <select value={comparisonId} onChange={(e) => setComparisonId(e.target.value)}>
              {detail.revisions.map((r) => (
                <option value={r.id} key={r.id}>
                  Versión {r.version} · {formatTime(r.createdAt)}
                </option>
              ))}
            </select>
          </label>
          <Comparator
            title={
              reviewAction === "correct"
                ? "Versión conservada y corrección propuesta"
                : "Versión conservada y vigente"
            }
            before={{
              label: `Versión ${comparison.version}`,
              meta: `Autor ${actorLabel(comparison.actorId)} · ${formatTime(comparison.createdAt)}`,
            }}
            after={{
              label: reviewAction === "correct" ? "Corrección propuesta" : "Versión vigente",
            }}
            fields={[
              ...textFields.map((f) => ({
                id: f.key,
                label: f.label,
                before: executionSectionText(f.key, comparison.execution, order.definition),
                after: executionSectionText(f.key, data, order.definition),
                changed:
                  comparison.execution[f.key] !== data[f.key] ||
                  JSON.stringify(comparison.execution.guided?.[f.key]) !==
                    JSON.stringify(data.guided?.[f.key]),
              })),
              ...(["checklist", "fields", "parts", "evidence", "result", "followup"] as const).map(
                (key, index) => ({
                  id: key,
                  label: [
                    "Checklist",
                    "Campos capturados",
                    "Refacciones",
                    "Evidencia",
                    "Resultado",
                    "Seguimiento",
                  ][index]!,
                  before: describeValue(key, comparison.execution, order),
                  after: describeValue(key, data, order),
                  changed: JSON.stringify(comparison.execution[key]) !== JSON.stringify(data[key]),
                }),
              ),
            ]}
          />
        </section>
      )}
      <div className="execution-action-bar">
        <p id="execution-blocking" aria-live="polite">
          {assessment.missing.length ? (
            <a href="#execution-missing">
              Faltan {assessment.missing.length}{" "}
              {assessment.missing.length === 1 ? "paso" : "pasos"}
            </a>
          ) : (
            "Requisitos de ejecución completos"
          )}
          {dirty && " · Guarda los cambios antes de revisar el cierre."}
          {evidencePending && " · Espera la verificación de las evidencias."}
        </p>
        <div className="execution-actions" aria-describedby="execution-blocking">
          {done && (
            <ButtonLink icon="refresh" variant="secondary" href={executionHref("review")}>
              Ver historial actualizado
            </ButtonLink>
          )}
          {mode === "execute" && authorized && access.canWrite && (
            <>
              {
                <Button
                  icon="save"
                  loading={busy}
                  disabled={blocked || evidencePending}
                  onClick={async () => {
                    if (!local) {
                      await send("execution", data);
                      return;
                    }
                    rememberFocus();
                    setMessage("");
                    setBusy(true);
                    try {
                      await local.onSave();
                    } catch (error) {
                      setMessage(
                        error instanceof Error
                          ? error.message
                          : "No fue posible guardar el borrador en este dispositivo.",
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Guardar borrador
                </Button>
              }
              {local ? (
                <Button
                  icon="check-circle"
                  variant="secondary"
                  disabled={blocked || evidencePending}
                  onClick={local.onReview}
                >
                  Revisar cierre
                </Button>
              ) : blocked || evidencePending ? (
                <Button
                  icon="check-circle"
                  variant="secondary"
                  disabled
                  aria-describedby="execution-blocking"
                >
                  Revisar cierre
                </Button>
              ) : (
                <ButtonLink icon="check-circle" variant="secondary" href={executionHref("close")}>
                  Revisar cierre
                </ButtonLink>
              )}
            </>
          )}
          {mode === "close" && authorized && access.canWrite && (
            <Button
              icon="check-circle"
              loading={busy}
              disabled={
                blocked || evidencePending || !assessment.complete || !detail.revisions.length
              }
              onClick={() =>
                send("transitions", {
                  action:
                    data.result === "conforming"
                      ? "complete"
                      : data.result === "observations"
                        ? "observe"
                        : "reject",
                  reason: data.followup,
                })
              }
            >
              Confirmar cierre
            </Button>
          )}
          {mode === "review" && authorized && access.canWrite && (
            <Button
              icon="check-circle"
              loading={busy}
              disabled={
                blocked ||
                evidencePending ||
                reason.trim().length < 5 ||
                (reviewAction === "correct" && !assessment.complete)
              }
              onClick={() =>
                send("reviews", {
                  action: reviewAction,
                  reason,
                  ...(reviewAction === "correct" ? { execution: data } : {}),
                })
              }
            >
              Registrar{" "}
              {reviewAction === "cancel"
                ? "anulación"
                : reviewAction === "reopen"
                  ? "reapertura"
                  : "revisión"}
            </Button>
          )}
        </div>
      </div>
      {!local && (
        <section className="execution-panel">
          <h2>Versiones conservadas</h2>
          <ol>
            {detail.revisions.map((revision) => (
              <li key={revision.id}>
                Versión {revision.version} ·{" "}
                {{ draft: "Borrador", closure: "Cierre", correction: "Corrección" }[revision.kind]}{" "}
                · <time dateTime={revision.createdAt}>{formatTime(revision.createdAt)}</time> ·
                Autor {actorLabel(revision.actorId)}
                <p>{revision.reason}</p>
              </li>
            ))}
          </ol>
          <h2>Revisiones</h2>
          <ol>
            {detail.reviews.map((review) => (
              <li key={review.id}>
                {(
                  {
                    review: "Revisión",
                    correct: "Corrección",
                    request_correction: "Solicitud de corrección",
                    cancel: "Anulación",
                    reopen: "Reapertura",
                  } as Record<string, string>
                )[review.action] ?? review.action}{" "}
                · {formatTime(review.createdAt)} · Autor {actorLabel(review.actorId)}
                <p>{review.reason}</p>
              </li>
            ))}
          </ol>
        </section>
      )}
    </PageWidth>
  );
}
