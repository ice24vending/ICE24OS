import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ExecutionEvidence } from "@ice24/contracts";
import { useState } from "react";
import { DictationButton, DictationNotice } from "./dictation";
import { ExecutionSignature } from "./execution-signature";
import "./execution.css";

function Reception({ confirmed = false }: { confirmed?: boolean }) {
  const [value, setValue] = useState<Extract<ExecutionEvidence, { type: "signature" }> | undefined>(
    confirmed
      ? {
          type: "signature",
          requirementCode: "receiver",
          name: "Luz Prado",
          jobTitle: "Encargada de turno",
          confirmed: true,
          confirmedAt: "2026-10-20T16:00:00.000Z",
        }
      : undefined,
  );
  return (
    <section className="execution-panel">
      <ExecutionSignature
        code="receiver"
        label="Firma de quien recibe"
        value={value}
        disabled={false}
        machineId="demo"
        contextId="demo"
        csrfToken="demo"
        onChange={setValue}
        onInvalidate={() => setValue(undefined)}
        onPending={() => {}}
      />
    </section>
  );
}
function Notes() {
  const [value, set] = useState("Se revisó el filtro. El caudal se restableció.");
  return (
    <section className="execution-panel">
      <DictationNotice />
      <label>
        Diagnóstico
        <textarea value={value} onChange={(e) => set(e.target.value)} maxLength={8000} />
      </label>
      <DictationButton label="Diagnóstico" value={value} onChange={set} />
    </section>
  );
}
const meta = { title: "Mantenimiento/Firma y dictado", id: "field-controls" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
export const Pendiente: Story = { render: () => <Reception /> };
export const Confirmada: Story = { render: () => <Reception confirmed /> };
export const Dictado: Story = { render: () => <Notes /> };
