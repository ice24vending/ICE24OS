"use client";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button, Icon, StatusTag, LiveRegion } from "@ice24/ui";
import { maintenanceQuerySchema, type ScheduledActivity } from "@ice24/contracts";
import { ActivityTable } from "./activity-table";
import {
  activityDay,
  calendarDays,
  moveDay,
  movePeriod,
  parseDay,
  type CalendarView,
} from "./calendar-dates";
import { MAINTENANCE_LABELS, maintenanceTone } from "./maintenance-status";
import { MaintenanceMachineLink } from "./machine-link";
const label = (day: string, options: Intl.DateTimeFormatOptions) => {
  const text = new Intl.DateTimeFormat("es-MX", { timeZone: "UTC", ...options }).format(
    parseDay(day),
  );
  return text.charAt(0).toLocaleUpperCase("es-MX") + text.slice(1);
};
const countLabel = (count: number) => `${count} ${count === 1 ? "actividad" : "actividades"}`;
export function activitiesBelow(bottoms: readonly number[], edge: number) {
  return bottoms.filter((bottom) => bottom > edge).length;
}

export function MaintenanceCalendar({
  items,
  origin,
  today,
  canAssign,
  partial,
  canReadMachines = false,
}: {
  items: readonly ScheduledActivity[];
  origin?: string;
  today: string;
  canAssign: boolean;
  partial: boolean;
  canReadMachines?: boolean;
}) {
  const query = new URL(origin ?? "/maintenance", "https://ice24.invalid").searchParams;
  const initialDay = maintenanceQuerySchema.shape.from.safeParse(query.get("dia"));
  const initialView = query.get("escala");
  const [selected, setSelected] = useState(initialDay.data ?? today);
  const [view, setView] = useState<CalendarView>(
    initialView === "week" || initialView === "day" ? initialView : "month",
  );
  query.set("dia", selected);
  query.set("escala", view);
  const dayOrigin = origin ? `/maintenance?${query}` : undefined;
  const [announcement, setAnnouncement] = useState("");
  const days = calendarDays(selected, view);
  const urgency = (item: ScheduledActivity) =>
    [
      "critical",
      "overdue",
      "upcoming",
      "in_progress",
      "scheduled",
      "completed",
      "cancelled",
    ].indexOf(item.state);
  const grouped = new Map<string | null, ScheduledActivity[]>();
  for (const item of items) {
    const day = activityDay(item);
    const bucket = grouped.get(day) ?? [];
    bucket.push(item);
    grouped.set(day, bucket);
  }
  for (const bucket of grouped.values()) bucket.sort((a, b) => urgency(a) - urgency(b));
  const rows = grouped.get(selected) ?? [];
  const agenda = useRef<HTMLElement>(null);
  const [below, setBelow] = useState(0);
  useEffect(() => {
    const region = agenda.current?.querySelector<HTMLElement>(".ids-table__scroll");
    if (!region || view !== "month" || typeof ResizeObserver === "undefined") {
      setBelow(0);
      return;
    }
    const entries = Array.from(region.querySelectorAll(".ids-table__row"));
    const measure = () => {
      const remaining = region.scrollHeight - region.scrollTop - region.clientHeight;
      const edge = region.getBoundingClientRect().top + region.clientTop + region.clientHeight;
      setBelow(
        remaining > 0.5 && getComputedStyle(region).overflowY === "auto"
          ? activitiesBelow(
              entries.map((row) => row.getBoundingClientRect().bottom),
              edge,
            )
          : 0,
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(region);
    entries.forEach((row) => observer.observe(row));
    region.addEventListener("scroll", measure);
    measure();
    return () => {
      observer.disconnect();
      region.removeEventListener("scroll", measure);
    };
  }, [selected, view, items]);
  const undated = grouped.get(null) ?? [];
  const select = (day: string, focus = false) => {
    setSelected(day);
    if (day !== selected)
      setAnnouncement(
        `${label(day, { dateStyle: "full" })}. ${countLabel(grouped.get(day)?.length ?? 0)}.`,
      );
    if (focus)
      requestAnimationFrame(() =>
        document.querySelector<HTMLButtonElement>(`[data-calendar-day="${day}"]`)?.focus(),
      );
  };
  function keyDown(event: KeyboardEvent<HTMLButtonElement>, day: string) {
    const offset = (
      { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 } as Record<string, number>
    )[event.key];
    if (offset !== undefined) {
      event.preventDefault();
      select(moveDay(day, offset), true);
    } else if (["Home", "End", "PageUp", "PageDown"].includes(event.key)) {
      event.preventDefault();
      const week = calendarDays(day, "week");
      select(
        event.key === "Home"
          ? week[0]!
          : event.key === "End"
            ? week[6]!
            : movePeriod(day, view, event.key === "PageUp" ? -1 : 1),
        true,
      );
    }
  }
  return (
    <section className="maintenance-calendar" aria-label="Calendario de actividades">
      <LiveRegion className="ids-visually-hidden" aria-label="Cambio de calendario">
        {announcement}
      </LiveRegion>
      <div className="maintenance-calendar__toolbar">
        <div className="maintenance-calendar__period">
          <Button
            variant="tertiary"
            icon="chevron-left"
            aria-label="Periodo anterior"
            onClick={() => select(movePeriod(selected, view, -1))}
          />
          <h2>
            {view === "month"
              ? label(selected, { month: "long", year: "numeric" })
              : view === "week"
                ? `${label(days[0]!, { day: "numeric", month: "short" })} – ${label(days[6]!, { day: "numeric", month: "short", year: "numeric" })}`
                : label(selected, { dateStyle: "long" })}
          </h2>
          <Button
            variant="tertiary"
            icon="chevron-right"
            aria-label="Periodo siguiente"
            onClick={() => select(movePeriod(selected, view, 1))}
          />
          <Button variant="secondary" icon="calendar" onClick={() => select(today)}>
            Hoy
          </Button>
        </div>
        <div className="maintenance-calendar__views" role="group" aria-label="Vista del calendario">
          {(
            [
              ["month", "Mes"],
              ["week", "Semana"],
              ["day", "Día"],
            ] as const
          ).map(([value, text]) => (
            <Button
              key={value}
              variant="tertiary"
              icon={value === "day" ? "list" : "calendar"}
              aria-pressed={view === value}
              onClick={() => {
                if (view !== value)
                  setAnnouncement(`Vista: ${text}. ${label(selected, { dateStyle: "full" })}.`);
                setView(value);
              }}
            >
              {text}
            </Button>
          ))}
        </div>
      </div>
      <div className="maintenance-calendar__legend" aria-label="Leyenda de urgencia">
        <StatusTag tone="danger">Crítica</StatusTag>
        <StatusTag tone="warning">Vencida / Próxima</StatusTag>
        <StatusTag tone="info">Programada / En atención</StatusTag>
        <StatusTag tone="success">Completada</StatusTag>
      </div>
      <p className="maintenance-calendar__hint">
        Fechas locales de cada sucursal.
        {partial &&
          " Resultados parciales: hay más actividades en la siguiente página. Usa los filtros para acotar la consulta."}
      </p>
      <div className="maintenance-calendar__content">
        {view !== "day" && (
          <div className={`maintenance-calendar__grid maintenance-calendar__grid--${view}`}>
            {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((day) => (
              <span key={day} className="maintenance-calendar__weekday">
                {day}
              </span>
            ))}
            {days.map((day) => {
              const activities = grouped.get(day) ?? [];
              const urgent = activities.some((item) => item.state === "critical");
              return (
                <div
                  key={day}
                  className="maintenance-calendar__day"
                  data-outside={day.slice(0, 7) !== selected.slice(0, 7)}
                  data-selected={selected === day}
                  data-today={day === today}
                >
                  <button
                    type="button"
                    className="maintenance-calendar__select-day"
                    data-calendar-day={day}
                    title={
                      activities.length
                        ? activities
                            .slice(0, 2)
                            .map(
                              (item) =>
                                `${item.machineCode} · ${item.machineName} · ${item.name} · ${MAINTENANCE_LABELS[item.state]}`,
                            )
                            .join("\n")
                        : undefined
                    }
                    aria-pressed={selected === day}
                    aria-current={day === today ? "date" : undefined}
                    tabIndex={selected === day ? 0 : -1}
                    aria-label={`${label(day, { dateStyle: "full" })}, ${countLabel(activities.length)}${urgent ? ", incluye críticas" : ""}`}
                    onClick={() => select(day)}
                    onKeyDown={(event) => keyDown(event, day)}
                  >
                    <span className="maintenance-calendar__number">{Number(day.slice(8))}</span>
                    {activities.length > 0 && (
                      <span
                        className="maintenance-calendar__count"
                        data-tone={maintenanceTone(activities[0]!.state)}
                      >
                        <Icon name={urgent ? "danger" : "activity"} size={16} />
                        {activities.length}
                      </span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
        <section
          ref={agenda}
          className="maintenance-calendar__agenda"
          aria-label="Actividades del día"
        >
          <h3>
            {label(selected, { weekday: "long", day: "numeric", month: "long" })}{" "}
            <span>· {countLabel(rows.length)}</span>
            {below > 0 && (
              <span className="maintenance-calendar__more" aria-hidden="true">
                <Icon name="chevron-down" size={16} /> {below} más abajo
              </span>
            )}
          </h3>
          {!rows.length && (
            <p>No hay actividades {partial ? "en esta página " : ""}para el día seleccionado.</p>
          )}
          {rows.length > 0 && (
            <ActivityTable
              key={selected}
              items={rows}
              canAssign={canAssign}
              canReadMachines={canReadMachines}
              origin={dayOrigin}
              agenda
            />
          )}
        </section>
      </div>
      {undated.length > 0 && (
        <details className="maintenance-calendar__undated" open={query.get("sinFecha") === "1"}>
          <summary>Por uso o condición · {countLabel(undated.length)} sin fecha</summary>
          {undated.map((item) => (
            <p key={item.id}>
              <MaintenanceMachineLink
                item={item}
                canRead={canReadMachines}
                origin={dayOrigin ? `${dayOrigin}&sinFecha=1` : undefined}
              />{" "}
              · {item.name}{" "}
              <StatusTag tone={maintenanceTone(item.state)}>
                {MAINTENANCE_LABELS[item.state]}
              </StatusTag>
            </p>
          ))}
        </details>
      )}
    </section>
  );
}
