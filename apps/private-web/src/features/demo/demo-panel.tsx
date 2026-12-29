"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, type FormEvent } from "react";
import { Icon, ButtonLink } from "@ice24/ui";

export interface DemoPanelOption {
  readonly value: string;
  readonly label: string;
  readonly hint?: string;
}

export interface DemoPanelProps {
  readonly csrfToken: string;
  readonly persona: string;
  readonly account: string;
  readonly branch: string;
  readonly mode: string;
  readonly network: string;
  readonly scenario: string;
  readonly billing?: string;
  readonly maintenance?: string;
  readonly maintenanceOptions?: readonly DemoPanelOption[];
  readonly personas: readonly DemoPanelOption[];
  readonly accounts: readonly DemoPanelOption[];
  readonly branches: readonly DemoPanelOption[];
  readonly modes: readonly DemoPanelOption[];
  readonly networks: readonly DemoPanelOption[];
  readonly scenarios: readonly DemoPanelOption[];
  /** Whether the selected persona is limited to one branch (the branch selector applies). */
  readonly branchScoped: boolean;
}

/**
 * Simulated loss of connection: online-only services read `navigator.onLine` (useOnline), so
 * the override makes them show their real offline state. Undone when the simulation stops.
 */
function useSimulatedOffline(offline: boolean) {
  useEffect(() => {
    if (!offline) return;
    Object.defineProperty(navigator, "onLine", { configurable: true, get: () => false });
    window.dispatchEvent(new Event("offline"));
    return () => {
      Reflect.deleteProperty(navigator, "onLine");
      window.dispatchEvent(new Event("online"));
    };
  }, [offline]);
}

function Choice({
  name,
  label,
  value,
  options,
  help,
  disabled = false,
}: {
  name: string;
  label: string;
  value: string;
  options: readonly DemoPanelOption[];
  help?: string | undefined;
  disabled?: boolean;
}) {
  const helpId = help ? `demo-${name}-help` : undefined;
  return (
    <label className="demo-panel__field">
      <span>{label}</span>
      <select name={name} defaultValue={value} disabled={disabled} aria-describedby={helpId}>
        {options.map((option) => (
          <option key={option.value} value={option.value} title={option.hint}>
            {option.label}
          </option>
        ))}
      </select>
      {help && <small id={helpId}>{help}</small>}
    </label>
  );
}

/**
 * Floating "Demo" panel (F6-00). Only rendered by the root layout while ICE24_DEMO_MODE=1 outside
 * production; it lets reviewers switch persona, account, branch, account mode and network.
 * Permissions are not decided here: the server evaluates the chosen persona with
 * @ice24/authorization, like the API.
 */
export function DemoPanel(props: DemoPanelProps) {
  const returnTo = useRef<HTMLInputElement>(null);
  const pathname = usePathname();
  // A reviewer can switch examples before hydration attaches the submit handler.
  const fallback =
    pathname === "/subscription" || pathname === "/branches/new" ? pathname : "/summary";
  useSimulatedOffline(props.network === "offline");
  const persona = props.personas.find((option) => option.value === props.persona);
  const keepLocation = (event: FormEvent<HTMLFormElement>) => {
    if (returnTo.current)
      returnTo.current.value = `${window.location.pathname}${window.location.search}`;
    event.currentTarget.dataset.pending = "true";
  };
  return (
    <aside className="demo-panel" aria-label="Panel de demostración">
      <details>
        <summary>
          <span className="demo-panel__badge">Demo</span>
          <span>{persona?.label ?? "Persona"}</span>
        </summary>
        <p className="demo-panel__note">
          Datos ficticios. Las altas de sucursales se conservan durante la sesión. Cada persona usa
          sus permisos reales.
        </p>
        <form method="post" action="/api/demo" onSubmit={keepLocation}>
          <input type="hidden" name="csrfToken" value={props.csrfToken} />
          <input type="hidden" name="returnTo" ref={returnTo} defaultValue={fallback} />
          <Choice
            name="persona"
            label="Persona"
            value={props.persona}
            options={props.personas}
            help={persona?.hint}
          />
          <Choice name="account" label="Cuenta" value={props.account} options={props.accounts} />
          <Choice
            name="branch"
            label="Sucursal asignada"
            value={props.branch}
            options={props.branches}
            help={
              props.branchScoped
                ? "Sucursal del Administrador de sucursal y del Técnico."
                : "Solo aplica al Administrador de sucursal y al Técnico."
            }
          />
          <Choice
            name="mode"
            label="Estado de la cuenta"
            value={props.mode}
            options={props.modes}
          />
          <Choice name="network" label="Conexión" value={props.network} options={props.networks} />
          <Choice
            name="scenario"
            label="Escenario de ejemplos"
            value={props.scenario}
            options={props.scenarios}
            help="Solo aplica a las pantallas del menú «Ejemplos de interfaz»."
          />
          <Choice
            name="billing"
            label="Ejemplo de cobro"
            value={props.billing ?? "normal"}
            options={[
              { value: "normal", label: "Sucursales de la cuenta" },
              { value: "one", label: "1 sucursal · 20 máquinas" },
              { value: "two", label: "2 sucursales" },
            ]}
            help="Solo para Suscripción y Nueva sucursal. Se suman las altas de esta sesión."
          />
          <div className="demo-panel__actions">
            <Choice
              name="maintenance"
              label="Mantenimiento y offline (simulación)"
              value={props.maintenance ?? "normal"}
              options={props.maintenanceOptions ?? []}
              help="Para probar sin red, abre una orden como Técnico y pulsa Descargar para trabajar sin conexión. Conflictos y revocación son escenarios de revisión."
            />
            <button className="button button--primary" type="submit">
              <Icon name="filter" />
              Aplicar
            </button>
            <button className="button button--secondary" type="submit" name="action" value="exit">
              <Icon name="close" />
              Salir del demo
            </button>
          </div>
        </form>
        {props.persona === "technician" && process.env.NEXT_PUBLIC_ICE24_OFFLINE_SHELL === "1" && (
          <ButtonLink icon="download" variant="secondary" href="/maintenance/work-orders?view=mine">
            Preparar una descarga real de prueba
          </ButtonLink>
        )}
      </details>
    </aside>
  );
}
