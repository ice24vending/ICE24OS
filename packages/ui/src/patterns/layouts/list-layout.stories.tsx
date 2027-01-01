import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { MOBILE } from "../../components/base/stories-kit.js";
import { componentDocs } from "../../stories/catalog-kit.js";
import { FilterPanel, FilterRange, ListLayout, MoreFilters } from "./list-layout.js";
import { Button } from "../../components/base/button.js";
import { NavigationTabs } from "../../components/base/tabs.js";
import { DateField, Select } from "../../components/base/field.js";
import { FilterTextField } from "../../components/base/filter-text-field.js";
import { KpiCard } from "./dashboard-layout.js";
import { OperationalHeader, RowIdentity, PageHeader } from "./page-header.js";
import { LayoutMatrix, ListSample } from "./stories-kit.js";

const meta = {
  title: "Layouts/Lista",
  component: ListLayout,
  parameters: {
    layout: "padded",
    docs: {
      description: {
        component: componentDocs({
          summary:
            "Página de lista (UI_UX §11.3): encabezado, acciones, filtros, tabla que se vuelve tarjetas en móvil y paginación. Un estado global reemplaza la lista y conserva encabezado y filtros.",
          use: ["Catálogos y registros con filtros: máquinas, órdenes, documentos, auditoría."],
          avoid: [
            "Una sola entidad (usa DetailLayout).",
            "Ocultar filtros activos en móvil: las fichas quitables permanecen visibles al plegar los campos.",
            "Mover las pestañas de sección según el título: van en `navigation`, arriba del título.",
          ],
          accessibility: [
            "Un solo `h1` (PageHeader).",
            "El botón «Filtros» tiene `aria-expanded` y `aria-controls`.",
            "La tabla conserva su semántica también como tarjetas.",
          ],
          copy: ["«Solicitar alta», «Filtros (2)», «Página 1 de 3»."],
        }),
      },
    },
  },
} satisfies Meta;

export default meta;
// Samples render their own data, so stories take no args.
type Story = StoryObj;

export const Normal: Story = { render: () => <ListSample /> };

export const ModoLectura: Story = {
  name: "Modo lectura",
  render: () => <ListSample readOnly />,
};

export const Movil: Story = {
  name: "Móvil",
  globals: MOBILE,
  render: () => <ListSample />,
};

export const Encabezado: Story = {
  name: "Encabezado de página",
  render: () => (
    <PageHeader
      eyebrow="Operación"
      title="Máquinas"
      description="Encabezado común a todos los layouts: el único h1 de la página."
      actions={<Button>Acción primaria</Button>}
    />
  ),
};

const sectionTabs = (current: string) => (
  <NavigationTabs
    label="Mantenimiento"
    items={[
      { href: "#calendario", label: "Calendario", icon: "calendar" as const },
      { href: "#lista", label: "Lista", icon: "list" as const },
      { href: "#tickets", label: "Tickets", icon: "inbox" as const },
      { href: "#ordenes", label: "Órdenes", icon: "tool" as const },
    ].map((item) => ({ ...item, current: item.label === current }))}
  />
);

/** UXD-15: sibling screens keep the tabs in one place; title and actions name each screen. */
export const PestanasDeSeccion: Story = {
  name: "Pestañas de sección",
  render: () => (
    <div className="story-stack">
      <PageHeader
        title="Actividades programadas"
        description="Consulta las actividades y sus fechas locales en cada sucursal."
        navigation={sectionTabs("Lista")}
      />
      <PageHeader
        title="Tickets de mantenimiento"
        description="Consulta las fallas, su prioridad y quién las está atendiendo."
        actions={<Button icon="plus">Reportar una falla</Button>}
        navigation={sectionTabs("Tickets")}
      />
    </div>
  ),
};

/** The ListLayout filters on their own, for screens with another body (UXD-15). */
function FilterExample() {
  const [state, setState] = useState("open");
  const [query, setQuery] = useState("Centro");
  const [resetKey, reset] = useState(0);
  return (
    <FilterPanel
      chips={[
        ...(state ? [{ id: "state", label: "Estado: Abierta", onRemove: () => setState("") }] : []),
        ...(query ? [{ id: "q", label: `Búsqueda: ${query}`, onRemove: () => setQuery("") }] : []),
      ]}
      onClear={() => {
        setState("");
        setQuery("");
        reset((current) => current + 1);
      }}
    >
      <Select
        label="Estado"
        value={state}
        onChange={(event) => setState(event.target.value)}
        options={[
          { value: "", label: "Todos los estados" },
          { value: "open", label: "Abierta" },
        ]}
      />
      <FilterTextField label="Buscar" value={query} resetKey={resetKey} onValueChange={setQuery} />
    </FilterPanel>
  );
}
const filterPanel = () => <FilterExample />;

export const PanelDeFiltros: Story = { name: "Panel de filtros", render: filterPanel };

export const PanelDeFiltrosMovil: Story = {
  name: "Panel de filtros · móvil",
  globals: MOBILE,
  render: filterPanel,
};

/** Los secundarios mantienen el conteo al plegarse. El periodo agrupa dos campos nativos. */
export const MasFiltros: Story = {
  name: "Más filtros",
  render: () => (
    <FilterPanel>
      <Select label="Estado" options={[{ value: "", label: "Todos los estados" }]} />
      <MoreFilters active={1}>
        <Select label="Responsable" options={[{ value: "ana", label: "Ana Torres" }]} />
        <FilterRange>
          <DateField label="Desde" help={null} />
          <DateField label="Hasta" help={null} />
        </FilterRange>
      </MoreFilters>
    </FilterPanel>
  ),
};

export const MatrizDeEstados: Story = {
  name: "Matriz de estados",
  render: () => <LayoutMatrix component="ListLayout" Sample={ListSample} />,
};

export const Operacion: Story = {
  render: () => (
    <ListLayout
      operational
      title="Actividades"
      summary={
        <section className="summary-kpis" aria-label="Indicadores">
          {[2, 0, null].map((value, i) => (
            <KpiCard
              key={i}
              label={["Vencidas", "En atención", "Sin asignar"][i]!}
              value={value}
              period="Hoy"
              className={value ? "summary-urgent" : undefined}
            />
          ))}
        </section>
      }
    >
      <RowIdentity title="Revisión" secondary="Equipo 3 · Sin asignar" />
    </ListLayout>
  ),
};

export const EncabezadoOperativo: Story = {
  render: () => (
    <OperationalHeader
      indicators={
        <section className="summary-kpis" aria-label="Indicadores">
          <KpiCard label="Vencidas" value={0} period="Hoy" />
        </section>
      }
    >
      <h1>Resumen</h1>
    </OperationalHeader>
  ),
};
