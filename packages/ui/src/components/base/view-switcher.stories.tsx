import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { componentDocs, na, StateMatrix } from "../../stories/catalog-kit.js";
import { SegmentedControl, ViewSwitcher, type CollectionView } from "./view-switcher.js";

function Example({
  disabled = false,
  initial = "lista",
}: {
  disabled?: boolean;
  initial?: CollectionView;
}) {
  const [value, setValue] = useState<CollectionView>(initial);
  return <ViewSwitcher value={value} onChange={setValue} disabled={disabled} />;
}

const meta = {
  title: "Base/Alternador de vista",
  component: ViewSwitcher,
  parameters: {
    docs: {
      description: {
        component: componentDocs({
          summary:
            "Elección segmentada Tabla | Tarjetas con radios nativos. El adaptador de la pantalla conserva la URL y su preferencia de vista.",
          use: ["Dos presentaciones del mismo conjunto de registros."],
          avoid: ["Usarlo como navegación entre módulos o como pestañas de contenido distinto."],
          accessibility: [
            "Tab entra a la opción seleccionada; las flechas cambian la opción y el foco.",
            "Un solo anuncio por cambio de la persona; sin anuncio inicial ni al restaurar una preferencia.",
          ],
          copy: ["Tabla", "Tarjetas", "Vista de los registros"],
        }),
      },
    },
  },
} satisfies Meta<typeof ViewSwitcher>;

export default meta;
// Samples own their controlled state rather than accepting Storybook args.
type Story = StoryObj;

export const Normal: Story = { render: () => <Example /> };
export const Bloques: Story = { render: () => <Example initial="bloques" /> };
const HISTORY = [
  { value: "timeline", label: "Movimientos" },
  { value: "location", label: "Ubicación" },
  { value: "ownership", label: "Propiedad" },
  { value: "maintenance", label: "Mantenimientos" },
  { value: "tickets", label: "Tickets" },
  { value: "audit", label: "Auditoría" },
] as const;

function HistoryExample() {
  const [value, setValue] = useState<string>("timeline");
  return (
    <SegmentedControl
      label="Tipo de historial"
      options={HISTORY}
      value={value}
      onChange={setValue}
    />
  );
}

export const SegmentadoGenerico: Story = {
  name: "Control segmentado (historial)",
  render: () => <HistoryExample />,
  parameters: {
    docs: {
      description: {
        story:
          "SegmentedControl es la base del alternador: cualquier elección exclusiva con radios nativos y aspecto segmentado. Preparado para el historial de la máquina (UXD-22); no sustituye a NavigationTabs ni a filtros múltiples.",
      },
    },
  },
};

export const MatrizDeEstados: Story = {
  name: "Matriz de estados",
  render: () => (
    <StateMatrix
      component="ViewSwitcher"
      cells={{
        normal: <Example />,
        loading: <Example disabled />,
        empty: <Example />,
        error: na("el error de los registros se presenta en su panel de estado."),
        forbidden: na(
          "la pantalla oculta registros sin permiso; la preferencia no concede acceso.",
        ),
        readonly: <Example initial="bloques" />,
        disabled: <Example disabled />,
        focus: <Example />,
      }}
    />
  ),
};
