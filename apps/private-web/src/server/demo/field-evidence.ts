import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  createUploadSessionRequestSchema,
  completeUploadRequestSchema,
  fileObjectSchema,
  hasEvidenceFile,
  type FileObject,
  type WorkOrder,
  type WorkOrderExecution,
} from "@ice24/contracts";
import type { DemoRequest } from "./api";
import { demoOfflineKey } from "./offline-state";

// Simulated private storage for field exercises. Only metadata and a digest survive the PUT.
// Route handlers and server components have different module graphs in Next.
type Upload = { file: FileObject; token: string; expires: number; digest?: string };
const runtime = globalThis as typeof globalThis & { ice24FieldUploads?: Map<string, Upload> };
const uploads = (runtime.ice24FieldUploads ??= new Map<string, Upload>());
const denied = (status: number) =>
  Response.json({ message: "Evidencia de demostración no disponible." }, { status });

export function demoEvidenceResponse(
  request: DemoRequest,
  route: string,
  init: RequestInit,
): Response | undefined {
  const method = init.method ?? "GET";
  if (route === "files/upload-sessions" && method === "POST") {
    const parsed = createUploadSessionRequestSchema.safeParse(
      JSON.parse(typeof init.body === "string" ? init.body : "null"),
    );
    if (!parsed.success || parsed.data.purpose !== "equipment_evidence") return;
    const data = parsed.data,
      machineId = data.relatedResource.id;
    if (data.relatedResource.type !== "machine" || !data.mediaType.startsWith("image/")) return;
    if (
      !request.machines.some((m) => m.id === machineId) ||
      !request.authorize("files.upload", "WRITE", { machineId }).allowed
    )
      return denied(403);
    const fileId = randomUUID(),
      token = randomBytes(32).toString("base64url");
    const now = new Date(request.now).toISOString();
    const file = fileObjectSchema.parse({
      ...data,
      id: fileId,
      ownerAccountId: request.account.id,
      visibility: "private",
      status: "pending",
      audit: { createdAt: now, updatedAt: now, createdBy: request.subject.userId, rowVersion: 1 },
    });
    const expires = request.now + 15 * 60_000;
    if (uploads.size >= 2000) uploads.delete(uploads.keys().next().value!);
    uploads.set(demoOfflineKey(request, fileId), { file, token, expires });
    return Response.json(
      {
        fileId,
        uploadUrl: "https://demo.invalid/api/demo",
        method: "PUT",
        requiredHeaders: {
          "content-type": data.mediaType,
          "x-demo-file": fileId,
          "x-demo-upload": token,
        },
        uploadToken: token,
        expiresAt: new Date(expires).toISOString(),
        maximumSizeBytes: 10485760,
      },
      { status: 201 },
    );
  }
  const id = /^files\/([0-9a-f-]{36})(?:\/complete-upload)?$/.exec(route)?.[1];
  if (!id) return;
  const upload = uploads.get(demoOfflineKey(request, id));
  if (!upload) return;
  const file = upload.file,
    machineId = file.relatedResource.id;
  if (!request.machines.some((m) => m.id === machineId)) return denied(403);
  if (method === "GET" && route === "files/" + id)
    return request.can("files.read", { machineId }) ? Response.json(file) : denied(403);
  if (method !== "POST" || !route.endsWith("/complete-upload")) return;
  const parsed = completeUploadRequestSchema.safeParse(
    JSON.parse(typeof init.body === "string" ? init.body : "null"),
  );
  if (
    !request.authorize("files.upload", "WRITE", { machineId }).allowed ||
    file.audit.createdBy !== request.subject.userId
  )
    return denied(403);
  if (
    !parsed.success ||
    request.now > upload.expires ||
    parsed.data.uploadToken !== upload.token ||
    !upload.digest ||
    parsed.data.sha256 !== upload.digest
  )
    return denied(400);
  file.sha256 = upload.digest;
  file.status = "available";
  file.currentVersionId ??= randomUUID();
  return Response.json(
    {
      id: file.id,
      type: "FILE_SCAN",
      status: "queued",
      createdAt: new Date(request.now).toISOString(),
      links: { self: "/jobs/demo" },
    },
    { status: 202 },
  );
}

export async function receiveDemoEvidence(request: DemoRequest, put: Request) {
  const id = put.headers.get("x-demo-file");
  const upload = id ? uploads.get(demoOfflineKey(request, id)) : undefined;
  if (
    !upload ||
    upload.digest ||
    upload.expires < request.now ||
    put.headers.get("x-demo-upload") !== upload.token ||
    upload.file.audit.createdBy !== request.subject.userId ||
    !request.authorize("files.upload", "WRITE", { machineId: upload.file.relatedResource.id })
      .allowed
  )
    return denied(403);
  if (
    Number(put.headers.get("content-length")) !== upload.file.sizeBytes ||
    put.headers.get("content-type") !== upload.file.mediaType
  )
    return denied(400);
  const data = new Uint8Array(await put.arrayBuffer());
  if (data.length !== upload.file.sizeBytes || upload.digest) return denied(400);
  upload.digest = createHash("sha256").update(data).digest("hex");
  return new Response(null, { status: 204 });
}
export function verifyDemoEvidence(
  request: DemoRequest,
  order: WorkOrder,
  execution: WorkOrderExecution,
  closing: boolean,
): Response | undefined {
  const seen = new Set<string>();
  for (const item of execution.evidence.filter(hasEvidenceFile)) {
    if (seen.has(item.fileId)) return denied(400);
    seen.add(item.fileId);
    if (!request.can("files.read")) return denied(403);
    const file = uploads.get(demoOfflineKey(request, item.fileId))?.file;
    if (
      !file ||
      file.ownerAccountId !== request.account.id ||
      file.relatedResource.id !== order.machineId ||
      file.currentVersionId !== item.fileVersionId ||
      file.visibility !== "private" ||
      !file.mediaType.startsWith("image/") ||
      !["processing", "available"].includes(file.status) ||
      (item.type === "signature" && item.sha256 !== file.sha256)
    )
      return denied(400);
    if (closing && (file.status !== "available" || !file.sha256)) return denied(409);
  }
  return undefined;
}
