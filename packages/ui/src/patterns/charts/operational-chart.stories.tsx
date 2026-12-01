import type { Meta, StoryObj } from "@storybook/react-vite";
import { OperationalChart } from "./operational-chart.js";
const meta = {
  title: "Patrones/Gráfica operativa",
  component: OperationalChart,
  args: {
    title: "Estado operativo de máquinas",
    summary: "3 de 8 máquinas necesitan atención",
    items: [
      { label: "Disponible", value: 5, tone: "success" },
      { label: "En mantenimiento", value: 2, tone: "warning" },
      { label: "Fuera de servicio", value: 1, tone: "danger" },
    ],
  },
} satisfies Meta<typeof OperationalChart>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Apilada: Story = { args: { variant: "stacked" } };
export const Barras: Story = { args: { variant: "bars" } };
export const Columnas: Story = { args: { variant: "columns" } };

/** The same chart contracts with an empty account, one record, and sustained activity. */
function OperationScenario({ count }: { readonly count: number }) {
  const attention = Math.floor(count / 5);
  const resolved = Math.floor(count / 4);
  return (
    <div style={{ display: "grid", gap: "var(--space-4)" }}>
      <OperationalChart
        title="Estado operativo de máquinas"
        summary={`${attention} de ${count} máquinas necesitan atención`}
        variant="stacked"
        items={[
          { label: "Disponible", value: count - attention, tone: "success" },
          { label: "En mantenimiento", value: attention, tone: "warning" },
          { label: "Fuera de servicio", value: 0, tone: "danger" },
        ]}
      />
      <OperationalChart
        title="Tickets de hoy por estado y prioridad"
        summary={`${count - resolved} abiertos de ${count} reportados hoy`}
        total={count}
        hidePlotWhenEmpty
        emptyMessage="Sin tickets reportados hoy"
        items={[
          { group: "Por estado", label: "Pendiente de asignación", value: count - resolved },
          { group: "Por estado", label: "En atención", value: 0 },
          { group: "Por estado", label: "Resuelto", value: resolved },
          { group: "Por estado", label: "Cancelado", value: 0 },
          { group: "Por prioridad", label: "Baja", value: 0 },
          { group: "Por prioridad", label: "Normal", value: resolved },
          { group: "Por prioridad", label: "Alta", value: count - resolved },
          { group: "Por prioridad", label: "Crítica", value: 0 },
        ]}
      />
      <OperationalChart
        title="Órdenes por responsable"
        summary={`${count} órdenes activas`}
        hidePlotWhenEmpty
        emptyMessage="Sin órdenes activas"
        items={
          count === 0
            ? []
            : count === 1
              ? [{ label: "Ana Martínez", value: 1 }]
              : [
                  { label: "Ana Martínez", value: count - resolved },
                  { label: "Luis Hernández Rodríguez", value: resolved },
                ]
        }
      />
      <OperationalChart
        title="Mantenimientos próximos"
        summary={`${count} actividades programadas`}
        variant="columns"
        items={[
          { label: "20 oct", value: count },
          { label: "21 oct", value: 0 },
          { label: "22 oct", value: 0 },
        ]}
      />
    </div>
  );
}

export const SinRegistros: Story = {
  name: "Sin registros (0)",
  render: () => <OperationScenario count={0} />,
};
export const UnRegistro: Story = {
  name: "Un registro (1)",
  render: () => <OperationScenario count={1} />,
};
export const MuchosRegistros: Story = {
  name: "Muchos registros (40)",
  render: () => <OperationScenario count={40} />,
};

export const MatrizDeEstados: Story = {
  name: "Matriz de estados",
  render: (args) => (
    <>
      <OperationalChart {...args} />
      <OperationalChart {...args} title="Sin actividades" summary="No hay pendientes" items={[]} />
      <OperationalChart
        {...args}
        title="Consulta no disponible"
        summary="No fue posible consultar los datos"
        items={null}
      />
      <OperationalChart
        {...args}
        title="Sin conexión"
        summary="Conéctate para consultar los datos"
        items={null}
      />
      <OperationalChart {...args} title="Cargando datos" summary="Espera un momento" items={null} />
      <OperationalChart
        {...args}
        title="Consulta en modo lectura"
        summary="5 disponibles; 3 necesitan atención"
      />
    </>
  ),
};
