import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { componentDocs, na, StateMatrix } from "../../stories/catalog-kit.js";
import { Button } from "./button.js";
import { FilterTextField, type FilterTextFieldProps } from "./filter-text-field.js";

function Example(props: Partial<FilterTextFieldProps>) {
  const [value, setValue] = useState(props.value ?? "");
  const [resetKey, reset] = useState(0);
  return (
    <div className="story-stack">
      <FilterTextField
        label="Buscar máquinas"
        {...props}
        value={value}
        resetKey={resetKey}
        onValueChange={setValue}
      />
      <p role="status">Búsqueda aplicada: {value || "Todas las máquinas"}</p>
      <Button
        variant="tertiary"
        onClick={() => {
          setValue("");
          reset((current) => current + 1);
        }}
      >
        Limpiar búsqueda
      </Button>
    </div>
  );
}

const meta = {
  title: "Base/Búsqueda con pausa",
  component: FilterTextField,
  parameters: {
    docs: {
      description: {
        component: componentDocs({
          summary:
            "Texto de filtro con respuesta local inmediata y aplicación tras 300 ms sin escribir o con Enter. La pantalla conserva la URL, el resultado y la validación.",
          use: ["Buscar nombres o folios sin enviar una consulta por cada carácter."],
          avoid: [
            "Campos de captura que no filtran registros.",
            "Enviar IDs incompletos sin la validación de la pantalla.",
          ],
          accessibility: [
            "Mantiene la etiqueta, ayuda, error y foco de TextField.",
            "No aplica texto durante composición; Enter aplica sin enviar un formulario.",
          ],
          copy: ["Buscar máquinas", "Folio o nombre"],
        }),
      },
    },
  },
} satisfies Meta<typeof FilterTextField>;
export default meta;
type Story = StoryObj;

export const Normal: Story = { render: () => <Example placeholder="Folio o nombre" /> };
export const MatrizDeEstados: Story = {
  name: "Matriz de estados",
  render: () => (
    <StateMatrix
      component="FilterTextField"
      cells={{
        normal: <Example value="Centro" />,
        loading: <Example disabled value="Centro" />,
        empty: <Example />,
        error: <Example error="Revisa la búsqueda." />,
        forbidden: na("la pantalla controla el permiso sobre los resultados."),
        readonly: <Example value="Centro" readOnly />,
        disabled: <Example disabled />,
        focus: <Example />,
      }}
    />
  ),
};
