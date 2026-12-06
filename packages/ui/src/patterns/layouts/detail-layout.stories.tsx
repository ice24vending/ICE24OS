import type { Meta, StoryObj } from "@storybook/react-vite";

import { MOBILE } from "../../components/base/stories-kit.js";
import { componentDocs } from "../../stories/catalog-kit.js";
import { DetailLayout } from "./detail-layout.js";
import { LayoutMatrix, DetailSample } from "./stories-kit.js";

const meta = {
  title: "Layouts/Detalle",
  component: DetailLayout,
  parameters: {
    layout: "padded",
    docs: {
      description: {
        component: componentDocs({
          summary:
            "Página de detalle (UI_UX §11.4, §14.6): identidad y folio, estados, acciones según permiso, resumen, pestañas con «Historial» al final y panel lateral que se apila en tableta y móvil.",
          use: ["Expediente de máquina, orden de trabajo, documento, usuario."],
          avoid: [
            "Acciones de gran alcance en el panel lateral (UI_UX §11.7).",
            "Mostrar acciones que el permiso no permite.",
          ],
          accessibility: [
            "Pestañas con flechas (Tabs).",
            "El panel lateral es un `complementary` con nombre.",
          ],
          copy: ["«Historial», «Programar mantenimiento», «Registrar lectura»."],
        }),
      },
    },
  },
} satisfies Meta;

export default meta;
// Samples render their own data, so stories take no args.
type Story = StoryObj;

export const Normal: Story = { render: () => <DetailSample /> };

export const RutaPropia: Story = {
  name: "Ruta propia y retorno a la lista",
  render: () => (
    <DetailLayout
      title="Despachadora Centro"
      identifier="ICE24-MTY-0001"
      breadcrumbs={[
        { label: "Máquinas", href: "/plantillas/lista?ubicacion=Centro&vista=bloques" },
        { label: "Despachadora Centro" },
      ]}
      backHref="/plantillas/lista?ubicacion=Centro&vista=bloques&volverA=fila-m1"
      backLabel="Volver a máquinas"
      summary={<p>Consulta el expediente y vuelve a la misma fila, conservando los filtros.</p>}
    />
  ),
};

export const NavegacionCompacta: Story = {
  name: "Navegación compacta",
  globals: MOBILE,
  render: () => (
    <DetailLayout
      title="Despachadora Centro"
      identifier="ICE24-MTY-0001"
      breadcrumbs={[
        { label: "Máquinas", href: "/plantillas/lista?ubicacion=Centro" },
        { label: "Despachadora Centro" },
      ]}
      backHref="/plantillas/lista?ubicacion=Centro&volverA=fila-m1"
      backLabel="Volver a Máquinas"
      summary={<p>En móvil queda un solo «Volver a Máquinas»: las migas no lo repiten.</p>}
    />
  ),
  parameters: {
    docs: {
      description: {
        story:
          "UXD-20: un solo «Volver a …» arriba, que regresa con los filtros, la vista y la posición. Las migas se conservan en tableta y escritorio; en móvil se ocultan cuando hay retorno explícito. El folio sigue junto al título.",
      },
    },
  },
};

export const FichaAdaptable: Story = {
  name: "Ficha adaptable",
  render: () => (
    <DetailLayout
      title="Despachadora Centro"
      identifier="ICE24-MTY-0001"
      backHref="/plantillas/lista?volverA=fila-m1"
      backLabel="Volver a Máquinas"
      summary={
        <>
          <p>Condición: disponible.</p>
          <p>Próximo mantenimiento: 12 dic 2026.</p>
          <p>Tickets abiertos: 1.</p>
        </>
      }
      aside={<p>Datos del registro y próximos eventos.</p>}
    />
  ),
  parameters: {
    docs: {
      description: {
        story:
          "Las fichas de datos usan el ancho completo (PageWidth «full»): el resumen se reparte en columnas según el espacio y el panel lateral se apila por debajo de 1024 px. Formularios y texto corrido siguen en PageWidth «reading»; no se ensancha globalmente.",
      },
    },
  },
};

export const ModoLectura: Story = {
  name: "Modo lectura",
  render: () => <DetailSample readOnly />,
};

export const Movil: Story = {
  name: "Móvil",
  globals: MOBILE,
  render: () => <DetailSample />,
};

export const MatrizDeEstados: Story = {
  name: "Matriz de estados",
  render: () => <LayoutMatrix component="DetailLayout" Sample={DetailSample} />,
};
