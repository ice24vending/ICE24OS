import { randomUUID } from "node:crypto";
import {
  catalogEntrySchema,
  catalogInputSchema,
  createAccountCatalogEntrySchema,
  updateOfficialCatalogEntrySchema,
  updateAccountCatalogEntrySchema,
  retireAccountCatalogEntrySchema,
  type CatalogEntry,
  type ErrorCode,
} from "@ice24/contracts";
import type { DemoRequest } from "./api";
import { DEMO_MODELS, demoIds } from "./fixtures";
import {
  demoCatalogChanges,
  demoOwnEntry,
  equipmentAccountCatalog,
  equipmentCatalog,
} from "./equipment";

const receipts = new Map<string, { fingerprint: string; result: unknown }>();
export function demoCatalogResponse(
  request: DemoRequest,
  route: string,
  init: RequestInit,
): Response | null {
  const match =
    /^(admin\/catalogs|account-catalog-entries)(?:\/([0-9a-f-]{36})(?:\/(retire))?)?$/.exec(route);
  if (!match) return null;
  const method = (init.method ?? "GET").toUpperCase();
  const official = match[1] === "admin/catalogs";
  if (method === "GET" && !match[2]) return null;
  const write = method !== "GET";
  const fail = (status: number, code: ErrorCode, message: string) =>
    Response.json(
      {
        error: {
          code,
          message,
          correlationId: demoIds.correlation(227),
          timestamp: new Date(request.now).toISOString(),
        },
      },
      { status },
    );
  const permission = official
    ? "equipment.admin"
    : write
      ? "equipment.catalog-manage"
      : "equipment.read";
  const decision = request.authorize(permission, write ? "WRITE" : "READ");
  if (!decision.allowed || (write && !request.subject.accountWide))
    return fail(
      403,
      decision.reason === "account_read_only" ? "ACCOUNT_READ_ONLY" : "FORBIDDEN",
      "No tienes permiso para esta acción.",
    );
  if (write && (official || match[3]) && request.subject.assuranceLevel !== "aal2")
    return fail(403, "FORBIDDEN", "Verifica tu segundo factor.");
  const own = equipmentAccountCatalog(request).find((row) => row.id === match[2]);
  const changes = demoCatalogChanges(request, official);
  const existing =
    changes.get(match[2] ?? "") ??
    equipmentCatalog(request).find(
      (row) => row.id === match[2] && row.scope === (official ? "OFFICIAL" : "ACCOUNT"),
    );
  if (match[2] && !existing) {
    if (
      !official &&
      equipmentCatalog(request).some((row) => row.id === match[2] && row.scope === "OFFICIAL")
    )
      return fail(403, "FORBIDDEN", "El catálogo oficial lo administra ICE24.");
    return fail(404, "NOT_FOUND", "Componente no disponible.");
  }
  if (!write) return Response.json(official ? existing : own);
  const headers = new Headers(init.headers);
  const key = headers.get("idempotency-key");
  if (!key || key.length < 8 || key.length > 200)
    return fail(400, "VALIDATION_FAILED", "Falta la clave de operación.");
  const receiptKey = `${request.state.csrf}:${request.account.id}:${request.subject.userId}:${route}:${key}`;
  const fingerprint = `${method}:${headers.get("if-match")}:${String(init.body)}`;
  const previous = receipts.get(receiptKey);
  if (previous)
    return previous.fingerprint === fingerprint
      ? Response.json(previous.result)
      : fail(409, "CONFLICT", "La clave ya fue utilizada con otros datos.");
  let body: unknown;
  try {
    body = JSON.parse(String(init.body));
  } catch {
    return fail(400, "VALIDATION_FAILED", "Datos inválidos.");
  }
  const retiring = match[3] === "retire";
  if ((existing && method !== (retiring ? "POST" : "PATCH")) || (!existing && method !== "POST"))
    return fail(400, "VALIDATION_FAILED", "Operación inválida.");
  const parsed = (
    retiring
      ? retireAccountCatalogEntrySchema
      : existing
        ? official
          ? updateOfficialCatalogEntrySchema
          : updateAccountCatalogEntrySchema
        : official
          ? catalogInputSchema
          : createAccountCatalogEntrySchema
  ).safeParse(body);
  if (!parsed.success) return fail(400, "VALIDATION_FAILED", "Revisa los datos del catálogo.");
  if (existing) {
    const version = headers.get("if-match")?.replace(/^W\//, "").replaceAll('"', "");
    if (!version) return fail(400, "VALIDATION_FAILED", "Falta versión esperada.");
    if (Number(version) !== existing.row_version || request.state.scenario === "conflict")
      return fail(
        412,
        "PRECONDITION_FAILED",
        "El componente cambió. Conserva tus datos y consulta la versión actual.",
      );
    if (existing.status !== "active") return fail(409, "CONFLICT", "El componente está retirado.");
  }
  const input = parsed.data;
  if (
    "compatibleModelIds" in input &&
    input.compatibleModelIds?.some((id) => !DEMO_MODELS.some((model) => model.id === id))
  )
    return fail(400, "VALIDATION_FAILED", "Modelo no disponible.");
  if (
    "code" in input &&
    [...equipmentCatalog(request), ...changes.values(), ...equipmentAccountCatalog(request)].some(
      (row) => row.scope === (official ? "OFFICIAL" : "ACCOUNT") && row.code === input.code,
    )
  )
    return fail(409, "CONFLICT", "El código ya existe en este catálogo.");
  let row: CatalogEntry;
  if ("reason" in input)
    row = { ...existing!, status: "retired", row_version: existing!.row_version + 1 };
  else
    row = catalogEntrySchema.parse({
      id: existing?.id ?? randomUUID(),
      scope: official ? "OFFICIAL" : "ACCOUNT",
      kind: "kind" in input ? input.kind : existing!.kind,
      code: "code" in input ? input.code : existing!.code,
      status: "active",
      row_version: (existing?.row_version ?? 0) + 1,
      data: { ...input },
    });
  changes.set(row.id, row);
  const result = official ? row : demoOwnEntry(row, request.now);
  if (receipts.size >= 1000) receipts.delete(receipts.keys().next().value!);
  receipts.set(receiptKey, { fingerprint, result });
  return Response.json(result, { status: existing ? 200 : 201 });
}
