import { createHash, randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import {
  fileObjectSchema,
  uploadSessionSchema,
  workOrderExecutionDetailSchema,
} from "@ice24/contracts";
import { demoApiResponse, DemoRequest } from "./api";
import { defaultDemoState } from "./state";
import { demoIds } from "./fixtures";
import { receiveDemoEvidence } from "./field-evidence";
it("verifies a private drawing before saving the demo draft and retains it alongside dictated text", async () => {
  const state = { ...defaultDemoState(), persona: "technician" as const };
  const post = (route: string, body: unknown) =>
    demoApiResponse(
      route,
      {
        method: "POST",
        headers: { "idempotency-key": randomUUID(), "if-match": 'W/"1"' },
        body: JSON.stringify(body),
      },
      state,
    );
  const bytes = "dibujo ficticio";
  const session = uploadSessionSchema.parse(
    await (
      await post("files/upload-sessions", {
        fileName: "firma.png",
        mediaType: "image/png",
        sizeBytes: bytes.length,
        purpose: "equipment_evidence",
        relatedResource: { type: "machine", id: demoIds.machine(1) },
      })
    ).json(),
  );
  const put = await receiveDemoEvidence(
    new DemoRequest(state, Date.now()),
    new Request(session.uploadUrl, {
      method: "PUT",
      headers: { ...session.requiredHeaders, "content-length": String(bytes.length) },
      body: bytes,
    }),
  );
  expect(put.status).toBe(204);
  const complete = "files/" + session.fileId + "/complete-upload";
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  expect(
    (await post(complete, { uploadToken: session.uploadToken, sha256: "f".repeat(64) })).status,
  ).toBe(400);
  expect((await post(complete, { uploadToken: session.uploadToken, sha256 })).status).toBe(202);
  const file = fileObjectSchema.parse(
    await (await demoApiResponse("files/" + session.fileId, {}, state)).json(),
  );
  const route = "work-orders/" + demoIds.job(2003) + "/execution";
  const read = async () =>
    workOrderExecutionDetailSchema.parse(await (await demoApiResponse(route, {}, state)).json())
      .revisions[0]!.execution;
  const signature = {
    type: "signature",
    name: "Luz Prado",
    jobTitle: "Encargada",
    confirmed: true,
    requirementCode: "signature",
    fileId: file.id,
    fileVersionId: file.currentVersionId,
    sha256,
  };
  const draft = {
    ...(await read()),
    diagnosis: "Nota dictada de demostración",
    evidence: [signature],
  };
  for (const patch of [
    { fileVersionId: randomUUID() },
    { sha256: "e".repeat(64) },
    { sha256: undefined },
  ])
    expect((await post(route, { ...draft, evidence: [{ ...signature, ...patch }] })).status).toBe(
      400,
    );
  expect((await post("work-orders/" + demoIds.job(2013) + "/execution", draft)).status).toBe(400);
  expect((await post(route, draft)).status).toBe(200);
  expect(await read()).toEqual(draft);
});
