import { expect, it } from "vitest";
import {
  conflictExecution,
  conflictFields,
  conflictFieldValue,
  conflictResolutionSchema,
} from "./conflicts.js";
import type { WorkOrderExecution } from "./evidence.js";
const execution = {
  checklist: [],
  fields: { pressure: 2 },
  diagnosis: "local",
  activitiesPerformed: "service",
  parts: [],
  tests: "tested",
  recommendation: "review",
  evidence: [],
  result: "conforming" as const,
  followup: "",
};
const conflict = {
  local: { execution },
  server: { execution: { ...execution, diagnosis: "server" } },
  current: { execution: { ...execution, diagnosis: "current" } },
};
it("selects explicit field sources without mutating either original snapshot", () => {
  const original = JSON.stringify(conflict);
  const choices = Object.fromEntries(
    conflictFields.map((f) => [f, f === "diagnosis" ? "server" : "local"]),
  ) as Record<(typeof conflictFields)[number], "server" | "local">;
  expect(
    conflictExecution(conflict, {
      strategy: "combine",
      choices,
      reason: "Verified",
      confirmed: true,
    }).diagnosis,
  ).toBe("current");
  expect(JSON.stringify(conflict)).toBe(original);
});
it("requires motive and explicit confirmation; no automatic winning version", () => {
  expect(
    conflictResolutionSchema.safeParse({ strategy: "local", reason: "", confirmed: true }).success,
  ).toBe(false);
  expect(
    conflictResolutionSchema.safeParse({ strategy: "local", reason: "Verified", confirmed: false })
      .success,
  ).toBe(false);
  expect(() =>
    conflictExecution(
      { local: conflict.local, server: conflict.server },
      { strategy: "combine", reason: "Verified", confirmed: true },
    ),
  ).toThrow();
});

it("combines guided answers with their text and preserves the selected source's legacy absence", () => {
  const local: WorkOrderExecution = {
    ...execution,
    diagnosis: "Excepción ficticia observada en campo",
    evidence: [
      {
        type: "signature",
        requirementCode: "receiver",
        name: "Luz Prado",
        jobTitle: "Encargada",
        fileId: crypto.randomUUID(),
        fileVersionId: crypto.randomUUID(),
        sha256: "a".repeat(64),
        confirmed: true,
      },
    ],
    guided: {
      version: 1,
      diagnosis: ["__other__"],
      activitiesPerformed: ["CLEAN"],
      tests: ["FLOW"],
      recommendation: ["__none__"],
    },
  };
  const server: WorkOrderExecution = { ...execution, diagnosis: "Diagnóstico histórico libre" };
  const sources = { local: { execution: local }, server: { execution: server } };
  const before = structuredClone(sources);
  const choices = Object.fromEntries(
    conflictFields.map((field) => [field, field === "diagnosis" ? "server" : "local"]),
  ) as NonNullable<Parameters<typeof conflictExecution>[1]["choices"]>;
  const merged = conflictExecution(sources, {
    strategy: "combine",
    choices,
    reason: "Comparación explícita de las dos versiones",
    confirmed: true,
  });
  expect(merged.evidence).toEqual(local.evidence);
  expect(merged.diagnosis).toBe(server.diagnosis);
  expect(merged.guided).toEqual({
    version: 1,
    activitiesPerformed: ["CLEAN"],
    tests: ["FLOW"],
    recommendation: ["__none__"],
  });
  expect(sources).toEqual(before);
  expect(
    conflictExecution(sources, {
      strategy: "combine",
      choices: Object.fromEntries(
        conflictFields.map((field) => [field, "server"]),
      ) as typeof choices,
      reason: "Conservar todos los apartados históricos",
      confirmed: true,
    }).guided,
  ).toBeUndefined();
});

it("detects guided-only conflicts, distinguishes unanswered from legacy, and keeps complete strategies", () => {
  const local: WorkOrderExecution = {
    ...execution,
    guided: { version: 1, diagnosis: ["BLOCKED"], tests: [] },
  };
  const current: WorkOrderExecution = {
    ...execution,
    guided: { version: 1, diagnosis: ["NORMAL"], tests: [] },
  };
  expect(conflictFieldValue(local, "diagnosis")).not.toEqual(
    conflictFieldValue(current, "diagnosis"),
  );
  expect(conflictFieldValue(local, "tests")).not.toEqual(conflictFieldValue(execution, "tests"));
  expect(conflictFieldValue(local, "parts")).toEqual([]);
  expect(conflictFieldValue(undefined, "diagnosis")).toBeUndefined();
  const sources = {
    local: { execution: local },
    server: { execution },
    current: { execution: current },
  };
  for (const strategy of ["local", "server"] as const) {
    const result = conflictExecution(sources, {
      strategy,
      reason: "Revisión explícita",
      confirmed: true,
    });
    expect(result).toEqual(strategy === "local" ? local : current);
    expect(result).not.toBe(strategy === "local" ? local : current);
  }
});
