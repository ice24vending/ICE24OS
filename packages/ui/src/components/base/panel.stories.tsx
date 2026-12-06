import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { componentDocs, na, StateMatrix } from "../../stories/catalog-kit.js";
import { Banner } from "./banner.js";
import { Button, ButtonLink } from "./button.js";
import { TextField } from "./field.js";
import { Panel } from "./panel.js";
import { MOBILE } from "./stories-kit.js";

/** Sample records (not product data). */
const FILES = ["Contrato de servicio.pdf", "Factura de diciembre.xml", "Plano de la sucursal.png"];

function ConsultationExample() {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div
      style={{
        display: "grid",
        gap: "var(--space-5)",
        gridTemplateColumns: open ? "minmax(0, 1fr) minmax(18rem, 26rem)" : "minmax(0, 1fr)",
        alignItems: "start",
      }}
    >
      <ul aria-label="Archivos" style={{ display: "grid", gap: "var(--space-3)", padding: 0 }}>
        {FILES.map((name) => (
          <li
            key={name}
            style={{ display: "flex", gap: "var(--space-3)", justifyContent: "space-between" }}
          >
            <span>{name}</span>
            <Button variant="secondary" size="sm" onClick={() => setOpen(name)}>
              Detalles
              <span className="ids-visually-hidden"> de {name}</span>
            </Button>
          </li>
        ))}
      </ul>
      <Panel
        mode="consulta"
        open={open !== null}
        onClose={() => setOpen(null)}
        title={open ?? ""}
        description="Datos y versiones del archivo."
        headerActions={
          <ButtonLink href="#pagina" variant="tertiary" size="sm">
            Abrir página
          </ButtonLink>
        }
      >
        <dl>
          <dt>Versión</dt>
          <dd>2 de 2</dd>
          <dt>Subido</dt>
          <dd>3 dic 2026, 10:15 · Hora del centro de México</dd>
        </dl>
      </Panel>
    </div>
  );
}

function TaskExample({ initiallyOpen = false }: { initiallyOpen?: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  const [draft, setDraft] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  // Unsaved changes: the host keeps the panel open and asks before discarding the draft.
  const close = () => (draft && !confirming ? setConfirming(true) : reset());
  const reset = () => {
    setOpen(false);
    setDraft("");
    setConfirming(false);
  };
  return (
    <>
      <Button onClick={() => setOpen(true)}>Subir archivo</Button>
      <Panel
        mode="tarea"
        open={open}
        onClose={close}
        dismissible={!busy}
        title="Subir archivo"
        description="El archivo queda privado para esta cuenta."
        footer={
          <>
            <Button
              variant="secondary"
              onClick={close}
              disabledReason={busy ? "Espera a que termine la carga." : undefined}
            >
              Cancelar
            </Button>
            <Button
              loading={busy}
              onClick={() => {
                setBusy(true);
                window.setTimeout(reset, 1500);
                window.setTimeout(() => setBusy(false), 1500);
              }}
            >
              Subir
            </Button>
          </>
        }
      >
        <TextField label="Descripción" value={draft} onChange={(e) => setDraft(e.target.value)} />
        {confirming && (
          <Banner
            tone="warning"
            title="Tienes cambios sin guardar"
            actions={
              <Button variant="secondary" size="sm" onClick={reset}>
                Descartar cambios
              </Button>
            }
          >
            Cierra otra vez o elige «Descartar cambios» para salir sin subir.
          </Banner>
        )}
      </Panel>
    </>
  );
}

const meta = {
  title: "Base/Panel lateral",
  component: Panel,
  parameters: {
    docs: {
      description: {
        component: componentDocs({
          summary:
            "Panel lateral con dos comportamientos explícitos (UXD-20). «consulta»: no modal en escritorio, deja la lista utilizable y no atrapa el foco; por debajo de 64rem se presenta a ancho completo y modal. «tarea»: siempre modal, con foco contenido y fondo inerte.",
          use: [
            "Consulta: Avisos y Archivos › Detalles en escritorio (UXD-24), con «Abrir página».",
            "Tarea: Subir archivo u otra acción breve que no debe mezclarse con la lista.",
          ],
          avoid: [
            "Avisos en celular: abre su propia página.",
            "Usar «consulta» para un formulario con cambios que deban protegerse.",
            "Más de un panel a la vez.",
          ],
          accessibility: [
            "Título accesible; Escape y «Cerrar» cierran salvo durante una operación (dismissible).",
            "Al abrir, el foco va al panel; al cerrar vuelve al elemento que lo abrió si el foco seguía en el panel.",
            "Consulta: región con nombre, sin trampa de foco ni fondo inerte.",
          ],
          copy: ["Cerrar", "Abrir página", "Subir archivo", "Tienes cambios sin guardar"],
        }),
      },
    },
  },
} satisfies Meta<typeof Panel>;

export default meta;
// Samples own their state rather than accepting Storybook args.
type Story = StoryObj;

export const Consulta: Story = {
  name: "Consulta (no modal)",
  render: () => <ConsultationExample />,
};

export const Tarea: Story = {
  name: "Tarea (modal)",
  render: () => <TaskExample />,
};

export const TareaAbierta: Story = {
  name: "Tarea abierta",
  render: () => <TaskExample initiallyOpen />,
};

export const ConsultaMovil: Story = {
  name: "Consulta en móvil",
  globals: MOBILE,
  render: () => <ConsultationExample />,
};

const noop = () => undefined;
function StaticPanel({ busy = false, children }: { busy?: boolean; children?: string }) {
  return (
    <Panel mode="consulta" open onClose={noop} dismissible={!busy} title="Contrato de servicio.pdf">
      <p>{children ?? "Versión 2 de 2."}</p>
    </Panel>
  );
}

export const MatrizDeEstados: Story = {
  name: "Matriz de estados",
  render: () => (
    <StateMatrix
      component="Panel"
      cells={{
        normal: <StaticPanel />,
        loading: <StaticPanel busy>Subiendo… «Cerrar» vuelve al terminar.</StaticPanel>,
        empty: na("el contenido vacío lo explica la pantalla que abre el panel."),
        error: <StaticPanel>No fue posible cargar los datos. Inténtalo de nuevo.</StaticPanel>,
        forbidden: na("sin permiso no se ofrece la acción que abre el panel."),
        readonly: <StaticPanel>Solo lectura: los datos se consultan sin acciones.</StaticPanel>,
        disabled: <StaticPanel busy>Operación en curso: no se puede cerrar.</StaticPanel>,
        focus: <StaticPanel />,
      }}
    />
  ),
};
