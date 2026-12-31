"use client";

import { Button, Dialog, Icon } from "@ice24/ui";
import { useState } from "react";
import { useAccountAccess } from "../account-shell/access-provider";
import { linkLabel, type NavDestination } from "./destinations";

type Step = readonly [heading: string, detail: string];
export type HelpTips = Partial<Record<NavDestination["key"], Step>>;

const GUIDES: Record<NavDestination["key"], readonly [Step, Step]> = {
  bitacora: [
    ["Localiza un registro", "Filtra por sucursal o busca el nombre de la máquina."],
    ["Consulta la evidencia", "Abre la ficha de sanitización para ir a la orden relacionada."],
  ],
  analisis: [
    ["Elige una muestra", "Busca agua o hielo y abre su informe de ejemplo."],
    ["Compara el resultado", "El color compara datos ficticios con una referencia sin validar."],
  ],
  verificaciones: [
    ["Localiza un hallazgo", "Filtra las acciones por sucursal o máquina."],
    ["Revisa la acción", "Abre la ficha para consultar el responsable y la fecha de cierre."],
  ],
  summary: [
    ["Revisa el alcance", "Comprueba la cuenta, la sucursal y la máquina en la barra superior."],
    ["Elige un pendiente", "Abre un indicador para consultar los registros que forman la cifra."],
  ],
  branches: [
    ["Localiza una sucursal", "Busca por nombre, código o ciudad y elige el estado."],
    [
      "Consulta sus máquinas",
      "Abre la ficha de la sucursal para revisar sus equipos y próximos mantenimientos.",
    ],
  ],
  machines: [
    ["Encuentra el equipo", "Busca por nombre o folio y acota por sucursal."],
    [
      "Abre la ficha",
      "Consulta el estado del equipo y recorre sus pestañas para ver el historial.",
    ],
  ],
  requests: [
    ["Ubica la solicitud", "Consulta las solicitudes de alta de equipo dentro de tu alcance."],
    ["Comprueba el estado", "Revisa si el alta sigue en borrador o ya se envió a revisión."],
  ],
  maintenance: [
    ["Elige el mes", "Usa las flechas para buscar las fechas con mantenimiento programado."],
    ["Selecciona un día", "Consulta las actividades de esa fecha y la máquina correspondiente."],
  ],
  activities: [
    ["Acota la lista", "Filtra por sucursal, equipo o fecha de vencimiento."],
    ["Revisa la programación", "Identifica la actividad, su responsable y cuándo vence."],
  ],
  tickets: [
    ["Busca el ticket", "Filtra por estado y prioridad para localizar la falla."],
    ["Revisa la falla", "Abre el ticket para consultar el equipo afectado y su seguimiento."],
  ],
  parts: [
    ["Filtra las piezas", "Selecciona una máquina, sucursal o fecha de ejecución."],
    ["Consulta la orden", "Abre el folio para revisar los datos de la pieza y su instalación."],
  ],
  orders: [
    [
      "Elige una vista",
      "Localiza el folio en la lista o revisa el avance por etapa en el tablero.",
    ],
    ["Abre la orden", "Comprueba la máquina, la fecha límite y el responsable."],
  ],
  notifications: [
    ["Prioriza los avisos", "Filtra por estado y revisa primero los que requieren atención."],
    ["Abre el mensaje", "Lee el detalle y comprueba si queda alguna acción pendiente."],
  ],
  files: [
    ["Identifica el archivo", "Localiza el nombre del documento y consulta su estado."],
    [
      "Revisa los detalles",
      "Abre el panel para ver las versiones y comprobar si la descarga está disponible.",
    ],
  ],
  account: [
    ["Comprueba la cuenta", "Abre Mi cuenta para revisar los datos registrados."],
    ["Consulta los módulos", "Identifica qué servicios están habilitados en esta cuenta."],
  ],
  configuration: [
    ["Selecciona un modelo", "Consulta los componentes de las máquinas de ese modelo."],
    ["Revisa las frecuencias", "Comprueba los intervalos de mantenimiento de cada componente."],
  ],
  users: [
    ["Busca a la persona", "Localiza su nombre o correo en la lista de usuarios."],
    ["Comprueba el acceso", "Revisa el rol, el alcance asignado y el último acceso."],
  ],
  transfers: [
    ["Identifica el movimiento", "Busca la transferencia que corresponde a la máquina."],
    ["Comprueba el avance", "Revisa el estado de la solicitud y la fecha del movimiento."],
  ],
  subscription: [
    ["Consulta el plan", "Comprueba el estado de la suscripción de la cuenta activa."],
    ["Revisa el periodo", "Identifica las fechas del ciclo y los importes disponibles."],
  ],
  audit: [
    ["Acota los eventos", "Elige el periodo, el tipo de evento o el resultado."],
    [
      "Abre un evento",
      "Comprueba quién realizó la acción, cuándo ocurrió y cuál fue el resultado.",
    ],
  ],
  jobs: [
    ["Localiza el trabajo", "Filtra los procesos por estado para encontrar el que te interesa."],
    [
      "Consulta el resultado",
      "Abre el trabajo y revisa sus intentos y el motivo de cualquier fallo.",
    ],
  ],
  ice24: [
    ["Elige la sección", "Consulta las cuentas, las validaciones o el catálogo de modelos."],
    ["Verifica el registro", "Abre su detalle y comprueba los datos y el estado actuales."],
  ],
  profile: [
    [
      "Verifica tus datos",
      "Consulta tus datos personales, el rol y el alcance que tienes en la cuenta.",
    ],
    [
      "Revisa tu seguridad",
      "Comprueba la verificación en dos pasos, tus sesiones y tu actividad reciente.",
    ],
  ],
  templates: [
    [
      "Abre un ejemplo",
      "Elige una lista, un detalle o un flujo para explorar con datos ficticios.",
    ],
    [
      "Cambia el escenario",
      "Usa el panel Demo para probar otra conexión o un estado de los ejemplos.",
    ],
  ],
};

export function NavigationHelp({
  destination,
  tip,
}: {
  destination: NavDestination;
  tip: Step | undefined;
}) {
  const [open, setOpen] = useState(false);
  const access = useAccountAccess();
  const steps = GUIDES[destination.key];
  const close = () => setOpen(false);
  return (
    <>
      <button
        type="button"
        className="shell-help"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Icon name="info" size={20} />
        <span>¿Cómo funciona?</span>
      </button>
      <Dialog
        open={open}
        onClose={close}
        size="sm"
        className="shell-guide"
        title={`${linkLabel(destination)} · ¿Cómo funciona?`}
        footer={<Button onClick={close}>Entendido</Button>}
      >
        <ol className="shell-guide__steps">
          {[...steps, ...(tip && access.mode === "ACTIVE" && access.online ? [tip] : [])].map(
            ([heading, detail], index) => (
              <li key={heading}>
                <span className="shell-guide__number" aria-hidden="true">
                  {index + 1}
                </span>
                <div>
                  <strong>{heading}</strong>
                  <p>{detail}</p>
                </div>
              </li>
            ),
          )}
        </ol>
      </Dialog>
    </>
  );
}
