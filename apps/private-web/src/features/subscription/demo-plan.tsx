import { Card } from "@ice24/ui";
import type { DemoQuote } from "../../server/demo/quote";
import { formatOperationalDate } from "../shared/operational-time";

const pesos = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
function Money({ minor }: { minor: number }) {
  return <strong className="demo-amount">{pesos.format(minor / 100)}</strong>;
}

function Example({ quote }: { quote: DemoQuote }) {
  if (!quote.example) return null;
  return (
    <p className="demo-example">
      Ejemplo de cobro · {quote.example === "one" ? "1 sucursal con 20 máquinas" : "2 sucursales"}
      {quote.active > (quote.example === "one" ? 1 : 2) && " más las altas de esta sesión"}
    </p>
  );
}

export function DemoPlan({ quote }: { quote: DemoQuote | null }) {
  const cycle = quote?.cycle;
  const archived = cycle && quote && cycle.billable > quote.active;
  return (
    <>
      {quote ? (
        <>
          <Example quote={quote} />
          <dl className="demo-plan">
            {cycle && (
              <div>
                <dt>
                  Este periodo · {cycle.billable}{" "}
                  {cycle.billable === 1 ? "sucursal facturable" : "sucursales facturables"}
                </dt>
                <dd>
                  <Money minor={cycle.currentMinor} />
                </dd>
              </div>
            )}
            <div>
              <dt>
                {cycle ? "Importe mensual" : "Estimado mensual al contratar"} · {quote.active}{" "}
                {quote.active === 1 ? "sucursal activa" : "sucursales activas"}
              </dt>
              <dd>
                <Money minor={quote.monthlyMinor} />
              </dd>
            </div>
            {cycle && (
              <div>
                <dt>
                  Próxima renovación ·{" "}
                  {formatOperationalDate(cycle.renewal, quote.timeZone, { dateOnly: true })}
                </dt>
                <dd>
                  <Money minor={quote.monthlyMinor} />
                </dd>
              </div>
            )}
          </dl>
          {cycle && (archived || cycle.prorated) && (
            <p className="demo-explanation">
              {archived && "La archivada se excluye al renovar, sin reembolso. "}
              {cycle.prorated && "Las altas solo pagan los días restantes."}
            </p>
          )}
        </>
      ) : (
        <p>No hay datos de sucursales para calcular el importe.</p>
      )}
      <dl>
        <dt>Capacidad</dt>
        <dd>Usuarios y máquinas ilimitados en cada sucursal.</dd>
        <dt>Otros planes</dt>
        <dd>Pendientes de definir.</dd>
      </dl>
    </>
  );
}

export function BranchImpact({ quote }: { quote: DemoQuote }) {
  const { cycle } = quote;
  return (
    <Card title="Impacto en la suscripción" className="branch-impact">
      <Example quote={quote} />
      <p>
        Demo sin cobros reales.{" "}
        {cycle ? "Importes en MXN." : "Estimación en MXN al contratar Mantenimiento."}
      </p>
      <dl className="branches-data">
        <div>
          <dt>Mensual actual</dt>
          <dd>
            <Money minor={quote.monthlyMinor} />
          </dd>
        </div>
        <div>
          <dt>Nuevo mensual</dt>
          <dd>
            <Money minor={quote.newMonthlyMinor} />
          </dd>
        </div>
      </dl>
      {cycle && cycle.todayMinor !== null && (
        <p>
          Proporcional de hoy · <Money minor={cycle.todayMinor} /> por {cycle.remaining} de{" "}
          {cycle.days} días, incluido hoy.
        </p>
      )}
    </Card>
  );
}
