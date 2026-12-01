import { Card } from "../../components/base/card.js";
import type { StatusTone } from "../../components/base/shared.js";

export interface ChartDatum {
  readonly label: string;
  readonly value: number;
  readonly tone?: StatusTone;
  readonly highlighted?: boolean;
  readonly group?: string;
}
export interface OperationalChartProps {
  readonly title: string;
  readonly summary: string;
  readonly items: readonly ChartDatum[] | null;
  readonly variant?: "stacked" | "bars" | "columns";
  /** Shared denominator, even when the same records appear in several groups. */
  readonly total?: number | undefined;
  readonly emptyMessage?: string;
  readonly hidePlotWhenEmpty?: boolean;
}

const markClass = (item: ChartDatum) =>
  `ids-operational-chart__mark ids-operational-chart__mark--${item.tone ?? "info"}`;
const datumName = (item: ChartDatum) => (item.group ? `${item.group}: ${item.label}` : item.label);

function ChartPlot({
  items,
  variant,
  scale,
  total,
}: {
  readonly items: readonly ChartDatum[];
  readonly variant: "stacked" | "bars" | "columns";
  readonly scale: number;
  readonly total: number | undefined;
}) {
  return (
    <div
      aria-hidden="true"
      className={`ids-operational-chart__plot ids-operational-chart__plot--${variant}`}
      style={
        variant === "columns"
          ? {
              gridTemplateColumns: `repeat(${Math.max(1, items.filter((item) => !item.highlighted).length)}, minmax(0,1fr))`,
            }
          : undefined
      }
    >
      {variant === "stacked" && (
        <svg
          viewBox="0 0 600 8"
          preserveAspectRatio="none"
          focusable="false"
          className="ids-operational-chart__stack"
        >
          <rect width="600" height="8" className="ids-operational-chart__track" />
          {items.map((item, index) => (
            <rect
              key={datumName(item)}
              x={
                (items.slice(0, index).reduce((sum, previous) => sum + previous.value, 0) / scale) *
                600
              }
              y="0"
              width={(item.value / scale) * 600}
              height="8"
              className={markClass(item)}
            />
          ))}
        </svg>
      )}
      {items.map((item) => (
        <div
          key={datumName(item)}
          className={`ids-operational-chart__item${item.highlighted ? " ids-operational-chart__item--highlighted" : ""}`}
        >
          {variant === "stacked" && (
            <svg viewBox="0 0 10 10" focusable="false" className="ids-operational-chart__swatch">
              <rect width="10" height="10" rx="2" className={markClass(item)} />
            </svg>
          )}
          <span className="ids-operational-chart__label">{item.label}</span>
          <strong className="ids-operational-chart__value">
            {total === undefined ? item.value : `${item.value} de ${total}`}
          </strong>
          {variant !== "stacked" && !item.highlighted && (
            <svg
              viewBox={variant === "columns" ? "0 0 48 120" : "0 0 600 8"}
              preserveAspectRatio="none"
              focusable="false"
              className="ids-operational-chart__bar"
            >
              <rect
                width={variant === "columns" ? 48 : 600}
                height={variant === "columns" ? 120 : 8}
                className="ids-operational-chart__track"
              />
              <rect
                x="0"
                y={variant === "columns" ? 120 - (item.value / scale) * 120 : 0}
                width={variant === "columns" ? 48 : (item.value / scale) * 600}
                height={variant === "columns" ? (item.value / scale) * 120 : 8}
                className={markClass(item)}
              />
            </svg>
          )}
        </div>
      ))}
    </div>
  );
}

/** SVG is visual only: the same named rows and exact values are available in a native table. */
export function OperationalChart({
  title,
  summary,
  items,
  variant = "bars",
  total,
  emptyMessage = "No hay registros en este periodo.",
  hidePlotWhenEmpty = false,
}: OperationalChartProps) {
  const sum = items?.reduce((count, item) => count + item.value, 0) ?? 0;
  const empty = (total ?? sum) === 0;
  const scale = Math.max(
    1,
    total ?? (variant === "stacked" ? sum : Math.max(...(items?.map((i) => i.value) ?? []))),
  );
  const groups = new Map<string, ChartDatum[]>();
  for (const item of items ?? []) {
    const name = item.group ?? "";
    groups.set(name, [...(groups.get(name) ?? []), item]);
  }
  return (
    <Card title={title} titleAs="h2" description={summary} className="ids-operational-chart">
      {items === null ? (
        <p className="ids-operational-chart__empty">Sin datos</p>
      ) : (
        <>
          {empty && <p className="ids-operational-chart__empty">{emptyMessage}</p>}
          {!(empty && hidePlotWhenEmpty) && groups.size > 0 && (
            <div className="ids-operational-chart__groups">
              {[...groups].map(([name, data]) => (
                <div className="ids-operational-chart__group" key={name}>
                  {name && <h3 className="ids-operational-chart__subtitle">{name}</h3>}
                  <ChartPlot items={data} variant={variant} scale={scale} total={total} />
                </div>
              ))}
            </div>
          )}
          <div className="ids-visually-hidden">
            <table>
              <caption>{title}: datos</caption>
              <thead>
                <tr>
                  <th scope="col">Categoría</th>
                  <th scope="col">Cantidad</th>
                  {total !== undefined && <th scope="col">Total</th>}
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={datumName(item)}>
                    <th scope="row">{datumName(item)}</th>
                    <td>{item.value}</td>
                    {total !== undefined && <td>{total}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Card>
  );
}
