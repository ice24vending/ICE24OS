import type { StatusTone } from "@ice24/ui";
import type { SanitarySection } from "../navigation/destinations";

export interface Reading {
  parameter: string;
  value: number | null;
  unit: string;
  reference?: { min?: number; max: number; source: string };
}

export interface Result {
  label: string;
  tone: StatusTone;
}

/** A comparison for the example, never an official decision or a machine status. */
export function compareReading({ value, reference }: Reading): Result {
  if (!reference || value === null || !Number.isFinite(value))
    return { label: "No evaluable", tone: "nodata" };
  if (value > reference.max || (reference.min !== undefined && value < reference.min))
    return { label: "Fuera de rango", tone: "danger" };
  return { label: "En rango", tone: "success" };
}

export interface SanitaryRecord {
  id: string;
  section: SanitarySection;
  title: string;
  type: string;
  machine: { name: string; code: string; branch: string };
  date: string;
  responsible: string;
  evidence: string;
  followUp: string;
  fields: Record<string, string>;
  result: Result;
  readings?: Reading[];
  order?: { id: string; folio: string };
}
