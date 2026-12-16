// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import type { MachineAttention } from "@ice24/contracts";
import { afterEach, expect, it } from "vitest";
import { attentionCauses, attentionGroups, MachinesAttention } from "./attention";

afterEach(cleanup);
const row = (n: number, values: Partial<MachineAttention>): MachineAttention => ({
  id: `c0000000-0000-4000-8000-00000000000${n}`,
  machine_code: `ICE24-00${n}`,
  name: `Máquina ${n}`,
  branch_id: "b0000000-0000-4000-8000-000000000001",
  branchName: "Centro",
  timezone: "America/Cancun",
  overdue: 0,
  upcoming: 0,
  overdueSince: null,
  nextDueAt: null,
  openTickets: 0,
  urgentTickets: 0,
  ...values,
});

it("lists each machine once; urgent wins and keeps every cause, with local dates", () => {
  const both = row(1, {
    overdue: 2,
    overdueSince: "2026-12-02T05:30:00Z",
    upcoming: 1,
    nextDueAt: "2026-12-10T18:00:00Z",
    urgentTickets: 1,
  });
  const ticketOnly = row(2, { overdue: null, upcoming: null, urgentTickets: 2 });
  const soon = row(3, { upcoming: 1, nextDueAt: "2026-12-09T18:00:00Z" });
  const groups = attentionGroups([both, ticketOnly, soon]);
  expect(groups.urgent).toEqual([both, ticketOnly]);
  expect(groups.upcoming).toEqual([soon]);
  expect(attentionCauses(both)).toEqual([
    "2 actividades vencidas, la primera el 2 dic 2026",
    "1 ticket de prioridad alta o crítica",
    "1 actividad vence el 10 dic 2026",
  ]);
});

it("opens the machine at its cause and reveals the rest of a long group", () => {
  const { rerender } = render(
    <MachinesAttention
      rows={[1, 2, 3, 4, 5].map((n) =>
        row(
          n,
          n === 1 ? { urgentTickets: 1 } : { overdue: 1, overdueSince: "2026-12-02T18:00:00Z" },
        ),
      )}
    />,
  );
  const urgent = screen.getByRole("region", { name: "Urgentes" });
  expect(within(urgent).getAllByRole("link")).toHaveLength(3);
  const href = (n: number) =>
    within(urgent)
      .getByRole("link", { name: `Ver máquina Máquina ${n}` })
      .getAttribute("href");
  expect(href(1)).toMatch(/01\?desde=%2Fsummary$/);
  expect(href(2)).toMatch(/02\?apartado=frequencies&desde=%2Fsummary$/);
  expect(screen.getByRole("link", { name: "Ver pendientes" }).getAttribute("href")).toBe(
    "/summary?pendientes=todos",
  );
  rerender(
    <MachinesAttention expanded rows={[1, 2, 3, 4, 5].map((n) => row(n, { urgentTickets: 1 }))} />,
  );
  expect(within(urgent).getAllByRole("link")).toHaveLength(5);
});

it("tells an empty answer from a failed one", () => {
  const { rerender } = render(<MachinesAttention rows={[]} />);
  expect(screen.getByText("Ninguna máquina requiere atención")).toBeTruthy();
  rerender(<MachinesAttention rows={null} />);
  expect(screen.queryByText("Ninguna máquina requiere atención")).toBeNull();
});
