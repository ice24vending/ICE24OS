// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { expectNoAxeViolations } from "./axe.test-utils.js";
import { StatusTag } from "./badge.js";
import { Button } from "./button.js";
import { CardSort, EmptyState, Table, type TableColumn } from "./table.js";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

interface Machine {
  readonly code: string;
  readonly branch: string;
  readonly cycles: number;
}

/** Test rows (not product data). */
const ROWS: readonly Machine[] = [
  { code: "M-002", branch: "Sucursal B", cycles: 40 },
  { code: "M-001", branch: "Sucursal A", cycles: 125 },
  { code: "M-010", branch: "Sucursal C", cycles: 7 },
];

const COLUMNS: readonly TableColumn<Machine>[] = [
  {
    id: "code",
    header: "Máquina",
    cell: (row) => row.code,
    sortValue: (row) => row.code,
    mono: true,
    mobile: "title",
  },
  { id: "branch", header: "Sucursal", cell: (row) => row.branch },
  {
    id: "cycles",
    header: "Ciclos",
    cell: (row) => row.cycles,
    sortValue: (row) => row.cycles,
    numeric: true,
  },
];

const codes = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[0]?.textContent);

describe("Table", () => {
  it("preserves direction when choosing a different card field", async () => {
    const user = userEvent.setup();
    const onSortChange = vi.fn();
    const { container } = render(
      <CardSort
        columns={COLUMNS.filter((column) => column.sortValue)}
        sort={{ columnId: "code", direction: "descending" }}
        onSortChange={onSortChange}
      />,
    );
    await expectNoAxeViolations(container);
    await user.selectOptions(screen.getByRole("combobox", { name: "Ordenar por" }), "cycles");
    expect(onSortChange).toHaveBeenCalledWith({ columnId: "cycles", direction: "descending" });
  });

  it("shares the card sort and direction with the table and omits unsortable fields", async () => {
    const user = userEvent.setup();
    const props = {
      caption: "Registros",
      columns: COLUMNS,
      rows: ROWS,
      getRowId: (row: Machine) => row.code,
    };
    const { rerender } = render(<Table {...props} view="bloques" />);
    const sort = screen.getByRole("combobox", { name: "Ordenar por" });
    expect(within(sort).queryByRole("option", { name: "Sucursal" })).toBeNull();
    await user.selectOptions(sort, "cycles");
    expect(codes()).toEqual(["M-010", "M-002", "M-001"]);
    await user.click(screen.getByRole("button", { name: /^Orden ascendente/ }));
    rerender(<Table {...props} view="lista" />);
    expect(codes()).toEqual(["M-001", "M-002", "M-010"]);
    const cycles = screen.getByRole("columnheader", { name: "Ciclos" });
    expect(cycles.getAttribute("aria-sort")).toBe("descending");
    await user.click(within(cycles).getByRole("button"));
    rerender(<Table {...props} view="bloques" />);
    expect(screen.getByRole("button", { name: /^Orden ascendente/ })).toBeTruthy();
    expect(codes()).toEqual(["M-010", "M-002", "M-001"]);
  });

  it("links the first data cell without making the row focusable or changing its role", async () => {
    const user = userEvent.setup();
    render(
      <Table
        caption="Registros"
        columns={COLUMNS.map((column) => ({ ...column, sortable: false }))}
        rows={ROWS}
        getRowId={(row) => row.code}
        getRowHref={(row) => `/plantillas/detalle/${row.code}`}
        getRowLinkId={(row) => `registro-${row.code}`}
      />,
    );
    const link = screen.getByRole("link", { name: "M-002" });
    expect(link.getAttribute("href")).toBe("/plantillas/detalle/M-002");
    expect(link.id).toBe("registro-M-002");
    expect(link.hasAttribute("data-row-link")).toBe(true);
    const row = link.closest("tr")!;
    expect(row.hasAttribute("role")).toBe(false);
    expect(row.hasAttribute("tabindex")).toBe(false);
    expect(row.cells[0]?.contains(link)).toBe(true);
    await user.tab(); // Existing scroll region.
    await user.tab();
    expect(document.activeElement).toBe(link);
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "M-001" }));
  });

  it("expands a plain click to the link but respects actions, selection and modified clicks", async () => {
    const action = vi.fn();
    const select = vi.fn();
    render(
      <Table
        caption="Registros"
        columns={COLUMNS}
        rows={ROWS.slice(0, 1)}
        getRowId={(row) => row.code}
        getRowHref={(row) => `/plantillas/detalle/${row.code}`}
        selectable
        onSelectionChange={select}
        rowActions={() => (
          <Button onClick={action}>
            <span>Consultar historial</span>
          </Button>
        )}
      />,
    );
    const link = screen.getByRole("link", { name: "M-002" });
    const navigate = vi.fn((event: Event) => event.preventDefault());
    link.addEventListener("click", navigate);
    fireEvent.click(screen.getByText("Sucursal B"));
    expect(navigate).toHaveBeenCalledTimes(1);
    const user = userEvent.setup();
    await user.click(screen.getByText("Consultar historial"));
    await user.click(screen.getByRole("checkbox", { name: "Seleccionar M-002" }));
    expect(action).toHaveBeenCalledOnce();
    expect(select).toHaveBeenCalledWith(["M-002"]);
    for (const modifier of ["ctrlKey", "metaKey", "shiftKey", "altKey"]) {
      fireEvent.click(screen.getByText("Sucursal B"), { [modifier]: true });
    }
    fireEvent.click(screen.getByText("Sucursal B"), { button: 1 });
    vi.spyOn(window, "getSelection").mockReturnValue({ toString: () => "Sucursal B" } as Selection);
    fireEvent.click(screen.getByText("Sucursal B"));
    expect(navigate).toHaveBeenCalledTimes(1);
    // The real link keeps its own modified-click event and browser default behavior.
    fireEvent.click(link, { ctrlKey: true });
    expect(navigate).toHaveBeenCalledTimes(2);
  });

  it("shows a decorative › only on rows with a destination and keeps one link per row", async () => {
    const { container } = render(
      <Table
        caption="Registros"
        columns={COLUMNS}
        rows={ROWS}
        getRowId={(row) => row.code}
        getRowHref={(row) => (row.code === "M-010" ? undefined : `/plantillas/detalle/${row.code}`)}
      />,
    );
    expect(screen.getByRole("columnheader", { name: "Detalle" })).toBeTruthy();
    const rows = screen.getAllByRole("row").slice(1);
    const chevrons = rows.map((row) => row.querySelectorAll(".ids-table__chevron").length);
    expect(chevrons).toEqual([1, 1, 0]);
    expect(rows.map((row) => within(row).queryAllByRole("link").length)).toEqual([1, 1, 0]);
    expect(container.querySelector(".ids-table__chevron")?.getAttribute("aria-hidden")).toBe(
      "true",
    );
    await expectNoAxeViolations(container);
  });

  it("moves the only link to a named row action for cards, without a second stop", async () => {
    const props = {
      caption: "Registros",
      columns: COLUMNS,
      rows: ROWS.slice(0, 2),
      getRowId: (row: Machine) => row.code,
      getRowLabel: (row: Machine) => `Máquina ${row.code}`,
      getRowHref: (row: Machine) => `/plantillas/detalle/${row.code}`,
      getRowLinkId: (row: Machine) => `fila-${row.code}`,
      rowLinkLabel: "Ver máquina",
    };
    const { container, rerender } = render(<Table {...props} view="lista" />);
    const link = screen.getByRole("link", { name: "Ver máquina Máquina M-002" });
    expect(link.id).toBe("fila-M-002");
    expect(link.closest("td")?.classList.contains("ids-table__go")).toBe(true);
    expect(screen.getAllByRole("link")).toHaveLength(2);
    // The first cell is plain text again: no nested or duplicated link to the same record.
    expect(within(screen.getAllByRole("row")[1]!).getAllByRole("cell")[0]?.querySelector("a")).toBe(
      null,
    );
    const navigate = vi.fn((event: Event) => event.preventDefault());
    link.addEventListener("click", navigate);
    fireEvent.click(screen.getByText("Sucursal B"));
    expect(navigate).toHaveBeenCalledOnce();
    // One keyboard stop per row: the action link itself.
    expect(link.closest("tr")!.querySelectorAll("a, button, input, [tabindex]")).toHaveLength(1);
    link.focus();
    rerender(<Table {...props} view="bloques" />);
    expect(screen.getByRole("link", { name: "Ver máquina Máquina M-002" })).toBe(link);
    expect(document.activeElement).toBe(link);
    await expectNoAxeViolations(container);
  });

  it("keeps linked rows and sort controls mounted while switching to blocks", async () => {
    const props = {
      caption: "Registros",
      columns: COLUMNS,
      rows: ROWS,
      getRowId: (row: Machine) => row.code,
      getRowHref: (row: Machine) => `/plantillas/detalle/${row.code}`,
    };
    const { container, rerender } = render(<Table {...props} view="lista" />);
    const link = screen.getByRole("link", { name: "M-002" });
    link.focus();
    rerender(<Table {...props} view="bloques" />);
    expect(screen.getAllByRole("table")).toHaveLength(1);
    expect(screen.getAllByRole("link")).toHaveLength(ROWS.length);
    expect(screen.getByRole("link", { name: "M-002" })).toBe(link);
    expect(document.activeElement).toBe(link);
    await userEvent.click(screen.getByRole("button", { name: /Ciclos/ }));
    expect(codes()).toEqual(["M-010", "M-002", "M-001"]);
    expect(screen.getByRole("columnheader", { name: /Ciclos/ }).getAttribute("aria-sort")).toBe(
      "ascending",
    );
    await expectNoAxeViolations(container);
  });

  it("lets keyboard users focus the horizontal scroll region", async () => {
    render(
      <Table caption="Mantenimiento" columns={COLUMNS} rows={ROWS} getRowId={(row) => row.code} />,
    );
    await userEvent.setup().tab();
    expect(document.activeElement).toBe(screen.getByRole("region", { name: "Mantenimiento" }));
  });
  it("has a caption, column headers and one row per record", () => {
    render(<Table caption="Máquinas" columns={COLUMNS} rows={ROWS} getRowId={(row) => row.code} />);
    expect(screen.getByRole("table", { name: "Máquinas" })).toBeDefined();
    expect(screen.getAllByRole("columnheader").map((th) => th.textContent)).toEqual([
      "Máquina",
      "Sucursal",
      "Ciclos",
    ]);
    expect(codes()).toEqual(["M-002", "M-001", "M-010"]);
    expect(screen.getAllByRole("cell")[0]?.className).toContain("ids-table__cell--mono");
    expect(screen.getAllByRole("cell")[1]?.getAttribute("data-label")).toBe("Sucursal");
  });

  it("sorts from the keyboard and reports it with aria-sort", async () => {
    const user = userEvent.setup();
    const onSortChange = vi.fn();
    render(
      <Table
        caption="Máquinas"
        columns={COLUMNS}
        rows={ROWS}
        getRowId={(row) => row.code}
        onSortChange={onSortChange}
      />,
    );
    const header = screen.getByRole("columnheader", { name: /Ciclos/ });
    expect(header.getAttribute("aria-sort")).toBeNull();
    await user.tab();
    await user.tab();
    await user.tab();
    expect(document.activeElement).toBe(within(header).getByRole("button"));
    await user.keyboard("{Enter}");
    expect(header.getAttribute("aria-sort")).toBe("ascending");
    expect(codes()).toEqual(["M-010", "M-002", "M-001"]);
    await user.keyboard(" ");
    expect(header.getAttribute("aria-sort")).toBe("descending");
    expect(codes()).toEqual(["M-001", "M-002", "M-010"]);
    expect(onSortChange).toHaveBeenLastCalledWith({ columnId: "cycles", direction: "descending" });
  });

  it("leaves the order to the API in server mode", async () => {
    const user = userEvent.setup();
    render(
      <Table
        caption="Máquinas"
        columns={COLUMNS}
        rows={ROWS}
        getRowId={(row) => row.code}
        sortMode="server"
      />,
    );
    await user.click(screen.getByRole("button", { name: /Máquina/ }));
    expect(codes()).toEqual(["M-002", "M-001", "M-010"]);
  });

  it("selects rows one by one and all at once", async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    render(
      <Table
        caption="Máquinas"
        columns={COLUMNS}
        rows={ROWS}
        getRowId={(row) => row.code}
        getRowLabel={(row) => row.code}
        selectable
        onSelectionChange={onSelectionChange}
      />,
    );
    await user.click(screen.getByRole("checkbox", { name: "Seleccionar M-001" }));
    expect(onSelectionChange).toHaveBeenLastCalledWith(["M-001"]);
    const all = screen.getByRole("checkbox", {
      name: "Seleccionar todas las filas",
    }) as HTMLInputElement;
    expect(all.indeterminate).toBe(true);
    expect(screen.getByRole("status", { name: "Selección de filas" }).textContent).toBe(
      "1 fila seleccionada",
    );
    await user.click(all);
    expect(onSelectionChange).toHaveBeenLastCalledWith(["M-002", "M-001", "M-010"]);
    expect(screen.getByRole("status", { name: "Selección de filas" }).textContent).toBe(
      "3 filas seleccionadas",
    );
  });

  it("shows loading, empty and error states", () => {
    const { container, rerender } = render(
      <Table caption="Máquinas" columns={COLUMNS} rows={[]} getRowId={(row) => row.code} loading />,
    );
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(screen.getByRole("status").textContent).toBe("Cargando máquinas…");
    rerender(
      <Table
        caption="Máquinas"
        columns={COLUMNS}
        rows={[]}
        getRowId={(row) => row.code}
        empty={<EmptyState title="Todavía no hay máquinas" />}
      />,
    );
    expect(screen.getByText("Todavía no hay máquinas")).toBeDefined();
    rerender(
      <Table
        caption="Máquinas"
        columns={COLUMNS}
        rows={ROWS}
        getRowId={(row) => row.code}
        error={<p>No fue posible cargar las máquinas.</p>}
      />,
    );
    expect(screen.getByText("No fue posible cargar las máquinas.")).toBeDefined();
    expect(screen.queryByText("M-001")).toBeNull();
  });

  it("has no axe violations with selection, actions, tags and footer", async () => {
    const { container } = render(
      <Table
        caption="Máquinas"
        columns={[
          ...COLUMNS,
          {
            id: "state",
            header: "Operación",
            cell: () => (
              <StatusTag tone="success" dimension="Operación">
                Disponible
              </StatusTag>
            ),
          },
        ]}
        rows={ROWS}
        getRowId={(row) => row.code}
        selectable
        rowActions={(row) => (
          <Button variant="tertiary" size="sm" aria-label={`Ver ${row.code}`}>
            Ver
          </Button>
        )}
        footer={<p>3 máquinas</p>}
      />,
    );
    await expectNoAxeViolations(container);
  });
});
