import { expect, it } from "vitest";
import { executionEvidenceSchema, hasEvidenceFile } from "./evidence.js";

const legacy = { type: "signature", requirementCode: "sign", name: "Luz Prado", confirmed: true };
const typed = { ...legacy, jobTitle: "Encargada", confirmedAt: "2026-10-20T16:00:00.000Z" };
const drawn = {
  ...typed,
  fileId: crypto.randomUUID(),
  fileVersionId: crypto.randomUUID(),
  sha256: "a".repeat(64),
};
it("keeps historical, keyboard and drawn receiver confirmations distinct", () => {
  for (const value of [legacy, typed, drawn]) {
    const evidence = executionEvidenceSchema.parse(value);
    expect(evidence).toEqual(value);
    expect(hasEvidenceFile(evidence)).toBe(value === drawn);
  }
});
it.each(["jobTitle", "fileId", "fileVersionId", "sha256"])(
  "rejects a drawing without %s",
  (key) => {
    expect(executionEvidenceSchema.safeParse({ ...drawn, [key]: undefined }).success).toBe(false);
  },
);
it("rejects an empty title, malformed digest and orphan file metadata", () => {
  for (const value of [
    { ...typed, confirmedAt: "10:00" },
    { ...drawn, jobTitle: " " },
    { ...drawn, sha256: "invalid" },
    { ...typed, sha256: drawn.sha256 },
    { ...typed, fileId: drawn.fileId },
  ])
    expect(executionEvidenceSchema.safeParse(value).success).toBe(false);
});
