// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Button } from "../../components/base/button.js";
import { NavigationTabs } from "../../components/base/tabs.js";
import { expectNoAxeViolations } from "../../components/base/axe.test-utils.js";
import { SystemState } from "../status/system-state.js";
import { DashboardLayout, KpiCard } from "./dashboard-layout.js";
import { DetailLayout } from "./detail-layout.js";
import { FilterPanel, FilterRange, ListLayout, MoreFilters } from "./list-layout.js";
import { MobileOperationalLayout } from "./mobile-operational-layout.js";
import { OperationalHeader, RowIdentity, PageHeader } from "./page-header.js";
import { WizardLayout } from "./wizard-layout.js";

afterEach(cleanup);

describe("PageHeader", () => {
  it("is the page's only h1, with eyebrow, description and actions", () => {
    render(
      <PageHeader
        eyebrow="Operación"
        title="Máquinas"
        description="6 equipos"
        actions={<Button>Solicitar alta</Button>}
      />,
    );
    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual([
      "Máquinas",
    ]);
    expect(screen.getByText("Operación")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Solicitar alta" })).toBeTruthy();
  });

  it("puts section tabs before the title so sibling screens share their place", () => {
    const { container } = render(
      <PageHeader
        title="Solicitudes"
        actions={<Button>Actualizar datos</Button>}
        navigation={
          <NavigationTabs
            label="Secciones"
            items={[
              { href: "/machines", label: "Máquinas", icon: "machine" },
              { href: "/machines?tab=requests", label: "Solicitudes", icon: "list", current: true },
            ]}
          />
        }
      />,
    );
    const nav = screen.getByRole("navigation", { name: "Secciones" });
    const title = screen.getByRole("heading", { level: 1 });
    expect(nav.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.querySelector(".ids-page-header")!.contains(nav)).toBe(false);
  });
});

describe("MoreFilters", () => {
  it("keeps the named FilterRange and its date values when folded", async () => {
    const user = userEvent.setup();
    render(
      <FilterPanel>
        <MoreFilters>
          <FilterRange>
            <input type="date" aria-label="Desde" defaultValue="2026-12-01" />
            <input type="date" aria-label="Hasta" defaultValue="2026-12-15" />
          </FilterRange>
        </MoreFilters>
      </FilterPanel>,
    );
    const toggle = screen.getByRole("button", { name: "Más filtros" });
    await user.click(toggle);
    const range = screen.getByRole("group", { name: "Rango de fechas" });
    expect(range.closest(".ids-more-filters")?.id).toBe(toggle.getAttribute("aria-controls"));
    await user.click(toggle);
    await user.click(toggle);
    expect(within(range).getByLabelText("Desde")).toHaveProperty("value", "2026-12-01");
    expect(within(range).getByLabelText("Hasta")).toHaveProperty("value", "2026-12-15");
  });
  it("counts applied secondary filters while folded and announces its state", async () => {
    render(
      <MoreFilters active={2}>
        <input aria-label="Responsable" />
      </MoreFilters>,
    );
    const toggle = screen.getByRole("button", { name: "Más filtros (2)" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    await userEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    const fields = document.getElementById(toggle.getAttribute("aria-controls")!)!;
    expect(fields.contains(screen.getByRole("textbox", { name: "Responsable" }))).toBe(true);
  });
});

describe("FilterPanel", () => {
  function AppliedFilters({ desktop = false }: { desktop?: boolean }) {
    const [selected, setSelected] = useState(["Estado: Abierta", "Sucursal: Centro"]);
    return (
      <>
        {desktop && <style>{".ids-list-layout__filters-toggle { display: none; }"}</style>}
        <FilterPanel
          activeFilters={99}
          chips={selected.map((label) => ({
            id: label,
            label,
            onRemove: () => setSelected((items) => items.filter((item) => item !== label)),
          }))}
          onClear={() => setSelected([])}
        >
          <input aria-label="Buscar" />
        </FilterPanel>
      </>
    );
  }

  it("keeps removable applied filters outside the folded fields and derives their count", async () => {
    render(<AppliedFilters />);
    const group = screen.getByRole("group", { name: "Filtros" });
    const first = screen.getByRole("button", { name: "Quitar Estado: Abierta" });
    const second = screen.getByRole("button", { name: "Quitar Sucursal: Centro" });
    expect(group.contains(first)).toBe(false);
    expect(screen.getByRole("button", { name: "Filtros (2)" }).getAttribute("aria-expanded")).toBe(
      "false",
    );
    await userEvent.click(first);
    expect(document.activeElement).toBe(second);
    expect(screen.getByRole("button", { name: "Filtros (1)" })).toBeTruthy();
    await userEvent.click(second);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Filtros" }));
    expect(screen.queryByRole("group", { name: "Filtros activos" })).toBeNull();
  });

  it("returns focus to a visible field when clearing every chip on desktop", async () => {
    render(<AppliedFilters desktop />);
    await userEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Buscar" }));
    expect(screen.queryByRole("button", { name: /^Quitar / })).toBeNull();
  });

  it("does not steal focus when a delayed removal finishes after the user moved on", async () => {
    const remove = vi.fn();
    const { rerender } = render(
      <FilterPanel chips={[{ id: "state", label: "Estado: Abierta", onRemove: remove }]}>
        <input aria-label="Buscar" />
      </FilterPanel>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Quitar Estado: Abierta" }));
    const field = screen.getByRole("textbox", { name: "Buscar" });
    field.focus();
    rerender(
      <FilterPanel chips={[]}>
        <input aria-label="Buscar" />
      </FilterPanel>,
    );
    expect(document.activeElement).toBe(field);
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it("restores focus only after an asynchronous clear actually removes the applied filters", async () => {
    const clear = vi.fn();
    const chips = [{ id: "state", label: "Estado: Abierta", onRemove: vi.fn() }];
    const { rerender } = render(
      <FilterPanel chips={chips} onClear={clear}>
        <input aria-label="Buscar" />
      </FilterPanel>,
    );
    const button = screen.getByRole("button", { name: "Limpiar filtros" });
    await userEvent.click(button);
    expect(clear).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(button);
    rerender(
      <FilterPanel chips={[]} onClear={clear}>
        <input aria-label="Buscar" />
      </FilterPanel>,
    );
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Filtros" }));
  });

  it("is the same folding filter group a screen can use outside ListLayout", async () => {
    render(
      <FilterPanel activeFilters={1} label="Filtros de órdenes">
        <input aria-label="Estado" />
      </FilterPanel>,
    );
    const toggle = screen.getByRole("button", { name: "Filtros de órdenes (1)" });
    const group = screen.getByRole("group", { name: "Filtros de órdenes" });
    expect(group.id).toBe(toggle.getAttribute("aria-controls"));
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    await userEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(within(group).getByRole("textbox", { name: "Estado" })).toBeTruthy();
  });

  it("shows only the label when no filter is active", () => {
    render(
      <FilterPanel>
        <input aria-label="Estado" />
      </FilterPanel>,
    );
    expect(screen.getByRole("button", { name: "Filtros" })).toBeTruthy();
  });
});

describe("ListLayout", () => {
  it("exposes applied chips and clearing through the same filter panel", async () => {
    const remove = vi.fn(),
      clear = vi.fn();
    render(
      <ListLayout
        title="Máquinas"
        filters={<input aria-label="Buscar" />}
        filterChips={[{ id: "state", label: "Estado: Disponible", onRemove: remove }]}
        onClearFilters={clear}
      >
        <p>Resultados</p>
      </ListLayout>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Quitar Estado: Disponible" }));
    await userEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    expect(remove).toHaveBeenCalledTimes(1);
    expect(clear).toHaveBeenCalledTimes(1);
  });

  it("folds the filters behind a toggle that says how many are active", async () => {
    render(
      <ListLayout
        title="Máquinas"
        filters={
          <label>
            Sucursal <select />
          </label>
        }
        activeFilters={2}
      >
        <p>Tabla</p>
      </ListLayout>,
    );
    const toggle = screen.getByRole("button", { name: "Filtros (2)" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    await userEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("group", { name: "Filtros" }).id).toBe(
      toggle.getAttribute("aria-controls"),
    );
  });

  it("replaces the list and pagination with a global state, keeping header and filters", () => {
    render(
      <ListLayout
        title="Máquinas"
        filters={<input aria-label="Buscar" />}
        status={<SystemState kind="error" />}
        pagination={<nav aria-label="Paginación" />}
      >
        <p>Tabla</p>
      </ListLayout>,
    );
    expect(screen.queryByText("Tabla")).toBeNull();
    expect(screen.queryByRole("navigation", { name: "Paginación" })).toBeNull();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Buscar" })).toBeTruthy();
  });
});

describe("DetailLayout", () => {
  const tabs = [{ id: "resumen", label: "Resumen", content: <p>Datos</p> }];

  it("accepts an explicit breadcrumb and return label without another h1", () => {
    render(
      <DetailLayout
        title="Despachadora Centro"
        breadcrumbs={[
          { label: "Máquinas", href: "/plantillas/lista?q=Centro" },
          { label: "Centro" },
        ]}
        backHref="/plantillas/lista?q=Centro&volverA=fila-m1"
        backLabel="Volver a máquinas"
      />,
    );
    expect(screen.getByRole("link", { name: "Volver a máquinas" }).getAttribute("href")).toBe(
      "/plantillas/lista?q=Centro&volverA=fila-m1",
    );
    expect(screen.getByRole("link", { name: "Máquinas" }).getAttribute("href")).toBe(
      "/plantillas/lista?q=Centro",
    );
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("marks breadcrumbs as collapsible on mobile only when an explicit return exists", () => {
    const crumbs = [{ label: "Máquinas", href: "/machines" }, { label: "Centro" }];
    const { rerender } = render(
      <DetailLayout title="Centro" breadcrumbs={crumbs} backHref="/machines?q=centro" />,
    );
    const nav = () => screen.getByRole("navigation", { name: "Ruta de navegación" });
    expect(nav().classList.contains("ids-detail-layout__crumbs--with-back")).toBe(true);
    rerender(<DetailLayout title="Centro" breadcrumbs={crumbs} />);
    expect(nav().classList.contains("ids-detail-layout__crumbs--with-back")).toBe(false);
  });

  it("lets the host supply its router link instead of duplicating the return action", () => {
    render(
      <DetailLayout
        title="Centro"
        backHref="/lista"
        backLink={<a href="/lista?volverA=fila-m1">Volver a máquinas</a>}
      />,
    );
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.queryByText("Regresar")).toBeNull();
  });

  it("puts the identifier above the title and history as the last tab", () => {
    render(
      <DetailLayout
        identifier="ICE24-MTY-0001"
        title="Despachadora Juárez"
        tabs={tabs}
        history={<p>Bitácora</p>}
        aside={<p>Próximos eventos</p>}
      />,
    );
    expect(screen.getByText("ICE24-MTY-0001")).toBeTruthy();
    const names = within(screen.getByRole("tablist"))
      .getAllByRole("tab")
      .map((tab) => tab.textContent);
    expect(names).toEqual(["Resumen", "Historial"]);
    expect(screen.getByRole("complementary", { name: "Datos del registro" })).toBeTruthy();
  });

  it("shows only the header and the state when forbidden", () => {
    render(
      <DetailLayout
        title="Despachadora Juárez"
        tabs={tabs}
        status={<SystemState kind="forbidden" />}
      />,
    );
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("Sin permiso");
  });
});

describe("WizardLayout", () => {
  const renderWizard = (props: Partial<Parameters<typeof WizardLayout>[0]> = {}) => {
    const finish = vi.fn();
    let valid = false;
    const view = render(
      <WizardLayout
        title="Solicitud de alta"
        steps={[
          {
            id: "datos",
            label: "Datos básicos",
            content: <p>Modelo</p>,
            validate: () => (valid ? [] : ["Elige el modelo de la máquina."]),
          },
          { id: "ubicacion", label: "Ubicación", content: <p>Sucursal</p> },
        ]}
        summary={<p>Resumen final</p>}
        onFinish={finish}
        {...props}
      />,
    );
    return { finish, view, makeValid: () => (valid = true) };
  };

  it("blocks «Siguiente» with the step's problems and focuses the step title", async () => {
    renderWizard();
    await userEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(screen.getByRole("alert").textContent).toContain("Elige el modelo de la máquina.");
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { level: 2, name: "Datos básicos" }),
    );
    expect(screen.getByText("Paso 1 de 3")).toBeTruthy();
  });

  it("walks to the review, lets the person go back and finishes once", async () => {
    const { finish, makeValid } = renderWizard();
    makeValid();
    await userEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { level: 2, name: "Ubicación" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(screen.getByText("Resumen final")).toBeTruthy();
    expect(screen.getByText("Paso 3 de 3")).toBeTruthy();
    expect(screen.getByRole("listitem", { current: "step" }).textContent).toContain("Revisión");
    await userEvent.click(screen.getByRole("button", { name: /Datos básicos.*volver/ }));
    expect(screen.getByText("Modelo")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    await userEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    await userEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(finish).toHaveBeenCalledOnce();
  });

  it("does not finish while blocked or already sending", async () => {
    const steps = [{ id: "uno", label: "Uno", content: null }];
    const finish = vi.fn();
    const { rerender } = render(
      <WizardLayout
        title="Alta"
        steps={steps}
        summary={null}
        onFinish={finish}
        finishDisabledReason="La cuenta está en modo lectura."
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    await userEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(screen.getByText("La cuenta está en modo lectura.")).toBeTruthy();
    rerender(
      <WizardLayout title="Alta" steps={steps} summary={null} onFinish={finish} finishing />,
    );
    await userEvent.click(screen.getByRole("button", { name: /Enviando/ }));
    expect(finish).not.toHaveBeenCalled();
  });

  it("has no axe violations", async () => {
    const { view } = renderWizard();
    await expectNoAxeViolations(view.container);
  });
});

describe("DashboardLayout and KpiCard", () => {
  it("says «Sin datos» instead of zero and flags partial data", () => {
    render(
      <DashboardLayout
        title="Inicio"
        kpis={[
          {
            label: "Producción",
            value: "1,240",
            unit: "kg",
            period: "Hoy",
            completeness: "partial",
          },
          { label: "Ventas", value: null, period: "Hoy" },
        ]}
      >
        <section aria-label="Alertas" />
      </DashboardLayout>,
    );
    const indicators = screen.getByRole("region", { name: "Indicadores" });
    const [production, sales] = within(indicators).getAllByRole("article");
    expect(production?.textContent).toContain("1,240 kg");
    expect(production?.textContent).toContain("Datos parciales");
    expect(sales?.textContent).toContain("Sin datos");
    expect(sales?.textContent).not.toContain("0");
  });

  it("renders a lone KpiCard with period and scope", () => {
    render(
      <KpiCard label="Máquinas disponibles" value={5} period="Ahora" context="2 sucursales" />,
    );
    expect(screen.getByRole("heading", { level: 3, name: "Máquinas disponibles" })).toBeTruthy();
    expect(screen.getByText("Ahora · 2 sucursales")).toBeTruthy();
  });

  it("draws the optional icon in its tone and hides it from screen readers", () => {
    const { container } = render(
      <KpiCard label="Alertas críticas" value={1} period="Ahora" icon="danger" tone="danger" />,
    );
    const icon = container.querySelector(".ids-card__icon--danger");
    expect(icon?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByRole("heading", { level: 3, name: "Alertas críticas" })).toBeTruthy();
  });

  it("marks only the active filter KPI with aria-current", () => {
    render(
      <>
        <KpiCard label="En atención" value={2} period="Ahora" href="/a" current />
        <KpiCard label="Resueltas" value={1} period="Ahora" href="/b" />
      </>,
    );
    const [active, other] = screen.getAllByRole("link");
    expect(active?.getAttribute("aria-current")).toBe("true");
    expect(other?.hasAttribute("aria-current")).toBe(false);
  });
});

describe("MobileOperationalLayout", () => {
  it("keeps the actions when a state replaces the content", () => {
    render(
      <MobileOperationalLayout
        title="OT-00241"
        subtitle="ICE24-MTY-0001 · Preventivo"
        backHref="/plantillas"
        progress={{ value: 6, max: 9, label: "Progreso 6 de 9" }}
        primaryAction={<Button>Completar</Button>}
        secondaryAction={<Button variant="secondary">Guardar en este dispositivo</Button>}
        status={<SystemState kind="offline" />}
      >
        <p>Checklist</p>
      </MobileOperationalLayout>,
    );
    expect(screen.queryByText("Checklist")).toBeNull();
    expect(screen.getByRole("link", { name: "Volver" }).getAttribute("href")).toBe("/plantillas");
    expect(screen.getByRole("progressbar", { name: "Progreso 6 de 9" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Completar" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Guardar en este dispositivo" })).toBeTruthy();
  });
});

it("makes an optional KPI one keyboard link with a named value", async () => {
  render(
    <KpiCard
      label="Máquinas disponibles"
      value={5}
      period="Ahora"
      context="de 8"
      href="/machines"
    />,
  );
  const link = screen.getByRole("link", { name: /Máquinas disponibles 5 Ahora/ });
  expect(link.getAttribute("href")).toBe("/machines");
  await userEvent.setup().tab();
  expect(document.activeElement).toBe(link);
});

it("keeps operational metrics inside the only page header, before navigation", () => {
  render(
    <ListLayout
      operational
      title="Órdenes"
      summary={<KpiCard label="Abiertas" value={0} period="Hoy" />}
      navigation={<nav>Lista</nav>}
    >
      <RowIdentity title="OT-1" secondary="Equipo 3" />
    </ListLayout>,
  );
  const header = screen.getByRole("banner");
  expect(within(header).getByRole("heading", { level: 1 }).textContent).toBe("Órdenes");
  expect(within(header).getByText("0")).toBeTruthy();
  expect(header.nextElementSibling?.textContent).toBe("Lista");
  expect(screen.getByText("OT-1").nextElementSibling?.textContent).toBe("Equipo 3");
});

it("does not create an empty group for a header without metrics", () => {
  render(
    <OperationalHeader compact>
      <h1>Órdenes</h1>
    </OperationalHeader>,
  );
  expect(screen.getByRole("banner").textContent).toBe("Órdenes");
  expect(screen.queryByRole("region")).toBeNull();
});
