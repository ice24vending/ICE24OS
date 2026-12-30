/**
 * Screens of the UX review gallery (`pnpm ux:snapshots`, F6-00). Each later Phase 6 task adds
 * its screens here; F6-12 reuses this same list for accessibility and visual regression.
 *
 * Screen captures run in the private web's demo mode: the `demo` fields select the fictitious
 * persona, account mode and simulated network (see apps/private-web/src/server/demo). Routes with
 * `storybook` capture a Storybook story instead (design-system foundations, F6-02).
 */
import {
  DEMO_ACCOUNTS,
  demoIds,
  demoMembershipId,
} from "../../apps/private-web/src/server/demo/fixtures";
import type { DemoState } from "../../apps/private-web/src/server/demo/state";

export interface ReviewViewport {
  readonly id: string;
  readonly label: string;
  readonly width: number;
  readonly height: number;
}

/** Established gallery viewports; wide-frame review uses PAGE_FRAME_VIEWPORTS below. */
export const REVIEW_VIEWPORTS: readonly ReviewViewport[] = [
  { id: "movil", label: "Móvil 375", width: 375, height: 812 },
  { id: "tableta", label: "Tableta 768", width: 768, height: 1024 },
  { id: "escritorio", label: "Escritorio 1280", width: 1280, height: 800 },
  { id: "escritorio-amplio", label: "Escritorio 1440", width: 1440, height: 900 },
];

/** UXD-14's focused frame review; keep the existing global baselines and their viewports. */
export const PAGE_FRAME_VIEWPORTS = [360, 768, 1280, 1600, 1920] as const;

export interface ReviewState {
  /** Build a real encrypted queue through the mobile flow before capturing the center. */
  readonly queuedWorkOrder?: boolean;
  readonly offlineAfterQueue?: boolean;
  readonly id: string;
  readonly label: string;
  /** Demo selection; omitted fields keep the defaults (owner, first account, active, online). */
  readonly demo?: Partial<
    Pick<
      DemoState,
      "persona" | "account" | "mode" | "network" | "focus" | "scenario" | "maintenance" | "billing"
    >
  >;
  /** `loading` captures the page while it is still waiting for the (slow) data. */
  readonly capture?: "loaded" | "loading";
  /** Open the floating demo panel before the capture. */
  readonly openDemoPanel?: boolean;
  /** Open the topbar context selector before the capture (F6-08). */
  readonly openContextSelector?: boolean;
  /** Interactions before the capture, e.g. sending an action to show its conflict (F6-10). */
  readonly steps?: readonly ReviewStep[];
  /** Wait for intentional focus after an interaction before resetting scroll for capture. */
  readonly focusAfterSteps?: string;
  /** Visible destination after a click that waits for a server mutation before navigating. */
  readonly readyAfterSteps?: string;
  /** A failed/slow section after the surrounding equipment workspace loads (UXD-00B). */
  readonly equipmentRequestState?: {
    readonly path: string;
    readonly state: "loading" | "error" | "offline";
  };
}

/** One interaction, located by accessible role/label like a person would find it. */
export type ReviewStep =
  | { readonly expand: string }
  | {
      readonly click: string;
      readonly role?: "button" | "checkbox" | "link" | "tab" | "radio" | "option";
    }
  | {
      readonly fill: string;
      readonly value: string;
      readonly role?: "combobox" | "textbox" | "searchbox";
    }
  | { readonly select: string; readonly value: string };

/** Gallery sections (F6-05), in the order of the Storybook catalog. */
export const REVIEW_SECTIONS = {
  maintenance: "Fase 7 — Mantenimiento y offline",
  pantallas: "Pantallas",
  fundamentos: "Fundamentos",
  base: "Componentes base",
  dominio: "Componentes de dominio",
  matriz: "Matrices de estados",
  patrones: "Patrones",
} as const;
export type ReviewSection = keyof typeof REVIEW_SECTIONS;

export interface ReviewRoute {
  readonly id: string;
  /** Gallery section; screens of the private web when omitted. */
  readonly section?: ReviewSection;
  readonly title: string;
  readonly path: string;
  /** What reviewers should look at on this screen. */
  readonly review: string;
  /** Captured without a demo session (public pages). */
  readonly anonymous?: boolean;
  /** Storybook story id (`iframe.html?id=…`); the capture comes from the static Storybook. */
  readonly storybook?: string;
  readonly states: readonly ReviewState[];
}

const normal: ReviewState = { id: "normal", label: "Normal (Dueño)" };
const readOnly: ReviewState = {
  id: "lectura",
  label: "Cuenta en modo lectura",
  demo: { mode: "READ_ONLY" },
};
const failing: ReviewState = {
  id: "error",
  label: "Error del servicio",
  demo: { network: "error" },
};
const offline: ReviewState = { id: "offline", label: "Sin conexión", demo: { network: "offline" } };
const loading: ReviewState = {
  id: "carga",
  label: "Cargando",
  demo: { network: "slow" },
  capture: "loading",
};
const iaStates: readonly ReviewState[] = [
  { id: "normal", label: "Normal (Administrador ICE24)", demo: { persona: "platform" } },
  { ...loading, demo: { persona: "platform", network: "slow" } },
  { id: "vacio", label: "Sin registros", demo: { persona: "platform", scenario: "empty" } },
  { ...failing, demo: { persona: "platform", network: "error" } },
  { ...offline, demo: { persona: "platform", network: "offline" } },
  { ...readOnly, demo: { persona: "platform", mode: "READ_ONLY" } },
];
const iaDenied: readonly ReviewState[] = [
  { id: "sin-permiso", label: "Sin permiso por URL (Dueño)" },
  { id: "tecnico", label: "Técnico (sin permiso)", demo: { persona: "technician" } },
  { id: "solo-lectura", label: "Solo lectura (sin permiso)", demo: { persona: "readonly" } },
  {
    id: "administrador",
    label: "Administrador de sucursal (sin permiso)",
    demo: { persona: "admin" },
  },
];
const forbidden = (persona: "technician" | "admin"): ReviewState => ({
  id: "sin-permiso",
  label: `Sin permiso (${persona === "technician" ? "Técnico" : "Administrador de sucursal"})`,
  demo: { persona },
});

/** One state per demo persona: the private shell each role receives (F6-06, F6-07). */
const PERSONA_STATES: readonly ReviewState[] = [
  { id: "dueno", label: "Dueño", demo: { persona: "owner" } },
  { id: "administrador", label: "Administrador de sucursal", demo: { persona: "admin" } },
  { id: "tecnico", label: "Técnico", demo: { persona: "technician" } },
  { id: "solo-lectura", label: "Solo lectura (Auditor)", demo: { persona: "readonly" } },
  { id: "operador-ice24", label: "Operador ICE24", demo: { persona: "ice24" } },
  { id: "admin-ice24", label: "Administrador ICE24", demo: { persona: "platform" } },
];

const lightTheme: ReviewState = { id: "normal", label: "Tema claro" };

const foundation = (id: string, title: string, storybook: string, review: string): ReviewRoute => ({
  id: `fundamentos-${id}`,
  section: "fundamentos",
  title: `Fundamentos · ${title}`,
  path: `Storybook · ${storybook}`,
  review,
  anonymous: true,
  storybook,
  states: [lightTheme],
});

/** Design-system foundations (F6-01 and F6-02), brand palette approved 15/10/2026 (ADR-025). */
const FOUNDATION_ROUTES: readonly ReviewRoute[] = [
  foundation(
    "marca",
    "Colores de marca",
    "fundamentos-colores--marca",
    "Los cuatro anclajes ICE24 (azul noche, azul de acción, celeste hielo y blanco) se reconocen como la marca.",
  ),
  foundation(
    "estados",
    "Colores de estado",
    "fundamentos-colores--estados",
    "Cada estado se distingue por texto e icono, no solo por color; los tonos no se confunden con la marca.",
  ),
  foundation(
    "semanticos",
    "Tokens semánticos",
    "fundamentos-colores--semanticos",
    "Superficies, texto, bordes, acciones y foco: qué color usa cada función.",
  ),
  foundation(
    "contraste",
    "Contraste",
    "fundamentos-colores--contraste",
    "Todas las combinaciones en uso cumplen WCAG 2.2 AA; las no permitidas están identificadas.",
  ),
  foundation(
    "tipografia",
    "Tipografía",
    "fundamentos-tipografía--escala",
    "Jerarquía legible de títulos, cuerpo, etiquetas y códigos.",
  ),
  foundation(
    "espaciado",
    "Espaciado",
    "fundamentos-espaciado--escala",
    "Escala de 4 px y área mínima de toque de 44 px.",
  ),
  foundation(
    "radios",
    "Radios",
    "fundamentos-espaciado--radios",
    "Esquinas moderadas: tarjetas que no parecen cápsulas.",
  ),
  foundation(
    "breakpoints",
    "Breakpoints",
    "fundamentos-espaciado--breakpoints",
    "Rangos de teléfono, tableta y escritorio.",
  ),
  foundation(
    "elevacion",
    "Elevación",
    "fundamentos-elevación--sombras",
    "Sombras suaves solo en superficies que flotan; capas ordenadas.",
  ),
  foundation(
    "movimiento",
    "Movimiento",
    "fundamentos-movimiento--duraciones",
    "Transiciones breves; con «reducir movimiento» no hay animación.",
  ),
];

const component = (
  id: string,
  title: string,
  storybook: string,
  review: string,
  section: ReviewSection = "base",
): ReviewRoute => ({
  id: `componentes-${id}`,
  section,
  title: `Componentes · ${title}`,
  path: `Storybook · ${storybook}`,
  review,
  anonymous: true,
  storybook,
  states: [lightTheme],
});

/** Base components of the design system (F6-03), following the approved visual direction. */
const COMPONENT_ROUTES: readonly ReviewRoute[] = [
  component(
    "botones",
    "Botones",
    "base-button--variantes",
    "Primario, secundario, terciario y peligro; cargando y deshabilitado con motivo visible.",
  ),
  component(
    "campos",
    "Campos de formulario",
    "base-campos-de-formulario--estados",
    "Etiqueta visible, obligatorio (*), ayuda, error con icono y modo lectura con borde punteado.",
  ),
  component(
    "seleccion",
    "Casillas, opciones e interruptores",
    "base-selección--estados",
    "Toda la fila se puede tocar; el estado no depende solo del color.",
  ),
  component(
    "chips",
    "Chips de estado",
    "base-statustag-y-badge--estados",
    "Tres estados de máquina por separado, cada uno con texto e icono.",
  ),
  component(
    "banners",
    "Banners",
    "base-banner--tonos",
    "Información, éxito, advertencia, error, modo lectura, sin conexión y auditoría.",
  ),
  component(
    "tarjetas",
    "Tarjetas",
    "base-card--variantes",
    "Superficie blanca con borde e icono en recuadro tenue.",
  ),
  component(
    "tabla",
    "Tabla",
    "base-table--seleccion",
    "Folios en monoespaciada, orden, selección y paginación; en móvil, tarjetas.",
  ),
  component(
    "tabla-vacia",
    "Tabla vacía",
    "base-table--vacia",
    "Estado vacío con icono, explicación y una acción principal.",
  ),
  component(
    "tabla-carga",
    "Tabla cargando",
    "base-table--carga",
    "Esqueleto sin movimiento con «reducir movimiento».",
  ),
  component(
    "dialogo",
    "Diálogo de confirmación",
    "base-dialog--confirmacion",
    "Título, consecuencia, motivo y botones claros; en móvil, hoja inferior.",
  ),
  component(
    "toast",
    "Toast",
    "base-toast--visibles",
    "Confirmaciones breves con acción opcional para deshacer.",
  ),
  component(
    "pestanas",
    "Pestañas",
    "base-tabs--playground",
    "Pestaña activa con subrayado y color; la deshabilitada se distingue.",
  ),
  component(
    "navegacion",
    "Navegación",
    "base-navegación--conjunto",
    "Barra lateral azul noche, navegación inferior móvil, migas de pan y paginación.",
  ),
];

/** Domain components (F6-04), composed from the base components. */
const DOMAIN_ROUTES: readonly ReviewRoute[] = [
  component(
    "triada",
    "Tríada de máquina",
    "dominio-machinetriad--estados",
    "Operación, técnico y sanitario siempre separados, con texto e icono; el crítico dominante resalta sin ocultar los otros.",
    "dominio",
  ),
  component(
    "alerta-critica",
    "Alerta crítica",
    "dominio-criticalalert--estados",
    "Fijada hasta «Enterado»; «Enterado» no resuelve; conflicto (412) explicado en la tarjeta con «Actualizar».",
    "dominio",
  ),
  component(
    "comparador",
    "Comparador",
    "dominio-comparator--estados",
    "Diferencias escritas («Cambió»), autor y fecha por versión, esperado contra real y resolución con motivo.",
    "dominio",
  ),
  component(
    "sincronizacion",
    "Sincronización",
    "dominio-syncstatus--estados",
    "Diez estados distinguibles sin color; reintento, conflicto, almacenamiento lleno y no disponible.",
    "dominio",
  ),
  component(
    "evidencia",
    "Captura de evidencia",
    "dominio-evidencia--matriz-de-estados",
    "Fotos, lecturas con unidad y rango, lote y confirmación por teclado.",
    "dominio",
  ),
  component(
    "almacenamiento-lleno",
    "Almacenamiento lleno",
    "dominio-syncstatus--almacenamiento-lleno",
    "El último cambio no se declara guardado; explica cómo recuperar espacio.",
    "dominio",
  ),
  component(
    "almacenamiento-no-disponible",
    "Almacenamiento no disponible",
    "dominio-syncstatus--almacenamiento-no-disponible",
    "Conserva el formulario y explica el bloqueo de almacenamiento.",
    "dominio",
  ),
  component(
    "modo-lectura",
    "Modo lectura",
    "dominio-modo-lectura--estados",
    "Mismo tratamiento (advertencia + candado) en barra global e indicador local; formulario bloqueado desde el inicio.",
    "dominio",
  ),
  component(
    "trabajos",
    "Estado de trabajos",
    "dominio-jobstatus--estados",
    "En cola, procesando, completado, reintento programado, fallido y en DLQ; reintento con motivo y conflicto.",
    "dominio",
  ),
];

const story = (
  id: string,
  title: string,
  storybook: string,
  review: string,
  section: ReviewSection,
): ReviewRoute => ({
  id,
  section,
  title,
  path: `Storybook · ${storybook}`,
  review,
  anonymous: true,
  storybook,
  states: [lightTheme],
});

/** Catalog patterns and screen mock-ups (F6-05). */
const PATTERN_ROUTES: readonly ReviewRoute[] = [
  story(
    "patron-formulario-lectura",
    "Patrón · Formulario en modo lectura",
    "patrones--formulario-modo-lectura",
    "Se avisa antes de empezar; los valores se leen y el botón explica por qué no guarda.",
    "patrones",
  ),
  story(
    "patron-lista-estados",
    "Patrón · Lista con estados",
    "patrones--lista-con-estados",
    "La lista vive en una tarjeta y resuelve datos, carga, vacío, error y sin permiso en el mismo lugar.",
    "patrones",
  ),
  story(
    "patron-confirmacion",
    "Patrón · Confirmación de acción sensible",
    "patrones--confirmacion-sensible",
    "Entidad, consecuencias, qué se conserva, motivo obligatorio y botón con el verbo.",
    "patrones",
  ),
  story(
    "patron-conflicto",
    "Patrón · Conflicto de sincronización",
    "patrones--conflicto-de-version",
    "La cola lleva al comparador; ninguna versión gana sola y el motivo es obligatorio.",
    "patrones",
  ),
  story(
    "maqueta-expediente",
    "Maqueta · Expediente de máquina",
    "pantallas-expediente-de-máquina--escritorio",
    "Jerarquía del expediente (Fase 7): identidad, tres estados, alerta fijada y dominios en pestañas.",
    "pantallas",
  ),
];

/** Steps that send the action of a template, so the panel's scenario shows its answer. */
const SEND_STEPS: Record<string, readonly ReviewStep[]> = {
  detalle: [{ click: "Registrar lectura" }],
  asistente: [
    { select: "Modelo", value: "IC-500" },
    { fill: "Número de serie", value: "FAB-44910" },
    { click: "Siguiente" },
    { select: "Sucursal", value: "Centro Monterrey" },
    { click: "Siguiente" },
    { click: "Adjuntaré la factura", role: "checkbox" },
    { click: "Siguiente" },
    { click: "Enviar solicitud" },
  ],
  panel: [{ click: "Marcar enterado" }],
  campo: [
    { click: "Limpiar tolva", role: "checkbox" },
    { click: "Prueba final de despacho", role: "checkbox" },
    { click: "Completar orden" },
  ],
};

/**
 * «Plantillas» (F6-09/F6-10): every layout in every global state. Network and account mode come
 * from the demo panel; empty, no permission and conflict from its «Escenario de ejemplos».
 */
const template = (
  slug: string,
  title: string,
  review: string,
  withConflict = true,
): ReviewRoute => ({
  id: `plantilla-${slug}`,
  title: `Plantilla · ${title}`,
  path: `/plantillas/${slug}`,
  review,
  states: [
    { id: "normal", label: "Con datos" },
    loading,
    { id: "vacio", label: "Vacío", demo: { scenario: "empty" } },
    { ...failing, label: "Error del servicio (con folio y reintento)" },
    { id: "sin-permiso", label: "Sin permiso", demo: { scenario: "forbidden" } },
    offline,
    readOnly,
    ...(withConflict
      ? [
          {
            id: "conflicto",
            label: "Conflicto de versión (412) al enviar",
            demo: { scenario: "conflict" as const },
            steps: SEND_STEPS[slug] ?? [],
          },
        ]
      : []),
  ],
});

const TEMPLATE_ROUTES: readonly ReviewRoute[] = [
  template(
    "lista",
    "Lista",
    "Encabezado, acción, filtros (en celular detrás de «Filtros»), tabla que se vuelve tarjetas y paginación. Cada estado reemplaza la lista y conserva encabezado y filtros.",
    false,
  ),
  template(
    "detalle",
    "Detalle",
    "Identidad y folio arriba, tres estados, acción según permiso, resumen, pestañas con «Historial» al final y panel lateral que baja en tableta y celular.",
  ),
  template(
    "asistente",
    "Flujo por pasos",
    "Se entiende en qué paso se va, qué falta para avanzar y qué se enviará en la revisión final.",
  ),
  template(
    "panel",
    "Dashboard",
    "Indicadores con periodo y «Sin datos» en vez de cero; alertas antes que tareas; la rejilla se adapta al ancho.",
  ),
  template(
    "campo",
    "Pantalla de campo",
    "Se puede usar con una mano y con guantes: botones de 64 px abajo, el estado de conexión junto al título y el guardado local siempre disponible.",
  ),
];

/** UXD-00: separate examples keep the existing Phase 6 screens available for comparison. */
const BASE_COMMON_STATES: readonly ReviewState[] = [
  normal,
  loading,
  { id: "vacio", label: "Vacío", demo: { scenario: "empty" } },
  { ...failing, label: "Error con folio" },
  offline,
  readOnly,
  { id: "tecnico", label: "Técnico", demo: { persona: "technician" } },
  { id: "solo-lectura", label: "Solo lectura", demo: { persona: "readonly" } },
  { id: "administrador", label: "Administrador de sucursal", demo: { persona: "admin" } },
];

const BASE_COMMON_ROUTES: readonly ReviewRoute[] = [
  story(
    "base-comun-ancho-completo",
    "Base común · Ancho completo",
    "layouts-ancho-de-página--completo",
    "Listas, tablas y paneles usan todo el ancho disponible con el margen del shell.",
    "patrones",
  ),
  story(
    "base-comun-ancho-lectura",
    "Base común · Ancho de lectura",
    "layouts-ancho-de-página--lectura",
    "Formularios y lecturas conservan una medida legible y se alinean a la izquierda.",
    "patrones",
  ),
  story(
    "base-comun-alternador",
    "Base común · Alternador de vista",
    "base-alternador-de-vista--normal",
    "Grupo de opciones Tabla/Tarjetas accesible por teclado; una región viva anuncia cada elección una sola vez.",
    "patrones",
  ),
  story(
    "base-comun-tabla",
    "Base común · Tabla con detalle",
    "base-table--filas-con-detalle",
    "Enlace real en la primera celda, ampliación del clic en la fila y encabezados ordenables con dirección escrita.",
    "patrones",
  ),
  story(
    "base-comun-tabla-bloques",
    "Base común · Tabla en bloques",
    "base-table--bloques-con-detalle",
    "Vista en bloques con el mismo enlace, estados y acciones independientes de la fila.",
    "patrones",
  ),
  story(
    "base-comun-ruta-propia",
    "Base común · Patrón de detalle",
    "layouts-detalle--ruta-propia",
    "Ruta de navegación, enlace Volver a la lista e identidad del registro, con regiones nombradas y un solo título principal.",
    "patrones",
  ),
  {
    id: "base-comun-lista",
    title: "Base común · Lista",
    path: "/plantillas/lista?ejemplo=base",
    review:
      "Lista de ancho completo; enlace real en la primera celda, fila que amplía el clic, ordenamiento y alternador Tabla/Tarjetas. Las acciones respetan el permiso de cada persona.",
    states: BASE_COMMON_STATES,
  },
  {
    id: "base-comun-bloques",
    title: "Base común · Tarjetas",
    path: "/plantillas/lista?ejemplo=base&vista=bloques",
    review:
      "La misma consulta se presenta en bloques con identidad, estados escritos y enlace al detalle; la URL conserva la vista elegida.",
    states: [normal, readOnly],
  },
  {
    id: "base-comun-detalle",
    title: "Base común · Detalle con ruta propia",
    path: "/plantillas/detalle/c0000000-0000-4000-8000-000000000001?desde=%2Fplantillas%2Flista%3Fejemplo%3Dbase%26q%3DMTY",
    review:
      "Detalle legible alineado a la izquierda, ruta de navegación y enlace Volver a máquinas. Conserva la consulta de origen y devuelve el foco al enlace de la fila.",
    states: BASE_COMMON_STATES,
  },
  {
    id: "base-comun-retorno",
    title: "Base común · Regreso a la lista",
    path: "/plantillas/lista?ejemplo=base&q=MTY",
    review:
      "Tras abrir el detalle y volver, el filtro se conserva y el foco visible termina en el enlace de la fila de origen, sin una segunda parada en el contenedor de la página.",
    states: [
      {
        id: "fila",
        label: "Foco en la fila de origen",
        steps: [
          { click: "ICE24-MTY-0001", role: "link" },
          { click: "Volver a máquinas", role: "link" },
        ],
        focusAfterSteps: "#fila-c0000000-0000-4000-8000-000000000001",
      },
    ],
  },
  {
    id: "base-comun-documentacion",
    title: "Base común · Uso del detalle",
    path: "/plantillas/detalle?ejemplo=base",
    review:
      "La plantilla Detalle explica cómo abrir una ruta propia, conservar filtros y vista y devolver el foco al origen; enlaza al ejemplo funcional.",
    states: [normal],
  },
];

/**
 * Deep links, «Regresar» and unsaved changes (F6-11). A link carries its account in `cuenta`:
 * one of the viewer's accounts asks to switch; any other gets «sin permiso» without saying
 * whether it exists.
 */
const NAVIGATION_ROUTES: readonly ReviewRoute[] = [
  {
    id: "cambios-sin-guardar",
    title: "Cambios no guardados",
    path: "/plantillas/asistente?desde=%2Fplantillas%2Flista%3Fq%3DMTY",
    review:
      "Al salir con datos escritos, la confirmación explica qué se pierde; «Seguir editando» es la opción segura y conserva lo escrito. Lo mismo ocurre con el botón atrás del navegador o del celular.",
    states: [
      {
        id: "regresar",
        label: "«Regresar» con un modelo elegido",
        steps: [
          { select: "Modelo", value: "IC-500" },
          { click: "Regresar", role: "link" },
        ],
      },
    ],
  },
  {
    id: "enlace-otra-cuenta",
    title: "Enlace de otra cuenta",
    path: `/plantillas/detalle?cuenta=${DEMO_ACCOUNTS.bajio.id}`,
    review:
      "Un enlace de otra de tus cuentas dice de cuál es y pide cambiar con un clic; no muestra datos hasta cambiar.",
    states: [{ id: "cambiar", label: "Dueño con acceso a la otra cuenta" }],
  },
  {
    id: "enlace-sin-permiso",
    title: "Enlace sin permiso",
    path: "/plantillas/detalle?cuenta=a0000000-0000-4000-8000-0000000000ff",
    review:
      "Un enlace de una cuenta sin acceso muestra «sin permiso» sin revelar el nombre de la cuenta ni si el registro existe.",
    states: [{ id: "sin-permiso", label: "Cuenta ajena o inexistente" }],
  },
];

/** A Storybook entry as listed in storybook-static/index.json. */
export interface StoryEntry {
  readonly id: string;
  readonly title: string;
  readonly type?: string;
}

/**
 * One gallery route per «Matriz de estados» story, discovered from the Storybook index so a new
 * component enters the gallery without editing this list (the catalog check requires it).
 */
export const matrixRoutes = (entries: readonly StoryEntry[]): ReviewRoute[] =>
  entries
    .filter((entry) => entry.id.endsWith("--matriz-de-estados"))
    .map((entry) => {
      const [group = "", name = entry.title] = entry.title.split("/");
      return story(
        `matriz-${entry.id.replace(/--matriz-de-estados$/u, "")}`,
        `Matriz · ${name} (${group})`,
        entry.id,
        "Los ocho estados en una vista: normal, carga, vacío, error, permiso denegado, modo lectura, deshabilitado y foco. Los que no aplican dicen por qué.",
        "matriz",
      );
    });

export const REVIEW_ROUTES: readonly ReviewRoute[] = [
  component(
    "iconos-componentes",
    "Íconos de catálogo",
    "base-iconos--juego",
    "UXD-27: catálogo de íconos lineales, incluidas las ocho categorías de componentes; cada forma acompaña su nombre.",
  ),
  {
    id: "catalogo-componentes",
    title: "Catálogo · Componentes y refacciones",
    path: "/account",
    review:
      "UXD-27: procedencia, descripción e ícono con texto; detalle oficial de consulta, alta propia con compatibilidad y datos opcionales. Datos ficticios.",
    states: [
      {
        id: "refacciones",
        label: "Refacciones",
        steps: [{ click: "Componentes y frecuencias" }, { click: "Refacciones", role: "radio" }],
      },
      {
        id: "oficial",
        label: "Detalle ICE24",
        steps: [{ click: "Componentes y frecuencias" }, { click: "Ver Compresor" }],
      },
      {
        id: "alta",
        label: "Crear componente propio",
        steps: [{ click: "Componentes y frecuencias" }, { click: "Crear componente propio" }],
      },
    ],
  },
  ...["Componentes", "Frecuencias y alertas", "Calendario"].map((tab, index): ReviewRoute => ({
    id: `machine-record-${["components", "frequencies", "calendar"][index]}`,
    title: `Ficha de máquina · ${tab}`,
    path: "/machines/c0000000-0000-4000-8000-000000000001",
    review: "UXD-04: paneles existentes, tablas accesibles y acciones según permiso.",
    states: [
      ...[
        normal,
        readOnly,
        { id: "vacio", label: "Sin registros", demo: { scenario: "empty" as const } },
        ...PERSONA_STATES.filter((state) =>
          ["administrador", "tecnico", "solo-lectura"].includes(state.id),
        ),
      ].map((state): ReviewState => ({
        ...state,
        ...(tab === "Calendario" && state.id === "vacio"
          ? { demo: { scenario: "empty", maintenance: "empty" } }
          : {}),
        steps: [{ click: tab, role: "tab" }],
      })),
      ...(["loading", "error", "offline"] as const).map((state): ReviewState => ({
        id: state === "loading" ? "carga" : state,
        label:
          state === "loading"
            ? "Cargando sección"
            : state === "error"
              ? "Error con folio"
              : "Sin conexión",
        ...(state === "loading" ? { capture: "loading" } : {}),
        steps: [{ click: tab, role: "tab" }],
        equipmentRequestState: {
          path:
            index === 2
              ? "maintenance/activities?machineId=c0000000-0000-4000-8000-000000000001&limit=100"
              : `machines/c0000000-0000-4000-8000-000000000001/${["components", "frequencies"][index]}`,
          state,
        },
      })),
    ],
  })),
  ...[
    {
      id: "datos",
      title: "Datos de cuenta",
      steps: [],
      path: `accounts/${DEMO_ACCOUNTS.polar.id}`,
    },
    {
      id: "usuarios",
      title: "Usuarios",
      steps: [{ click: "Usuarios" }],
      path: "account-users",
    },
    {
      id: "transferencias",
      title: "Transferencias",
      steps: [{ click: "Transferencias" }],
      path: "machine-transfers",
    },
    {
      id: "componentes",
      title: "Componentes y frecuencias",
      steps: [{ click: "Componentes y frecuencias" }],
      path: "account-frequency-overrides",
    },
  ].map((item): ReviewRoute => ({
    id: `configuracion-cuenta-${item.id}`,
    title: `Configuración de cuenta · ${item.title}`,
    path: "/account",
    review:
      "Cada pestaña con datos: cuenta visible y editable, módulos de solo lectura, transferencias enviadas en tabla y catálogo ICE24 (UXD-08).",
    states: [
      { ...normal, steps: item.steps },
      { ...readOnly, steps: item.steps },
      ...(item.id === "componentes" || item.id === "transferencias" || item.id === "usuarios"
        ? [
            {
              id: "vacio",
              label: "Sin registros",
              demo: { scenario: "empty" as const },
              steps: item.steps,
            },
          ]
        : []),
      ...(item.id === "datos"
        ? [
            {
              id: "bajio",
              label: "Cuenta del Bajío (módulo desactivado por ICE24)",
              demo: { account: "bajio" as const },
              steps: item.steps,
            },
          ]
        : []),
      ...(item.id === "datos" || item.id === "transferencias" || item.id === "usuarios"
        ? [{ ...PERSONA_STATES.find((state) => state.id === "solo-lectura")!, steps: item.steps }]
        : []),
      // UXD-08: loading, error with folio and offline of the tab's own request.
      ...(item.path
        ? (["loading", "error", "offline"] as const).map((state): ReviewState => ({
            id: state === "loading" ? "carga" : state,
            label:
              state === "loading"
                ? "Cargando"
                : state === "error"
                  ? "Error con folio"
                  : "Sin conexión",
            ...(state === "loading" ? { capture: "loading" } : {}),
            steps: item.steps,
            equipmentRequestState: { path: item.path!, state },
          }))
        : []),
    ],
  })),
  {
    id: "usuarios-invitar",
    title: "Usuarios · Invitar usuario",
    path: "/account/users/invite",
    review:
      "Pantalla propia: datos de la persona, rol con lo que permite y alcance; las máquinas solo con «Máquinas»; «Cancelar» vuelve a Usuarios (UXD-09).",
    states: [
      normal,
      {
        id: "maquinas",
        label: "Alcance por máquinas",
        steps: [{ click: "Máquinas", role: "radio" }],
      },
      {
        id: "validacion",
        label: "Campos obligatorios sin capturar",
        steps: [{ click: "Enviar invitación" }],
      },
      readOnly,
      PERSONA_STATES.find((state) => state.id === "solo-lectura")!,
      loading,
      failing,
      offline,
    ],
  },
  {
    id: "usuarios-ficha",
    title: "Usuarios · Ficha de usuario",
    path: `/account/users/${demoMembershipId("admin", "polar")}`,
    review:
      "Datos, rol y alcance con «Editar» y un solo «Guardar», actividad por día, semana o mes con enlaces y acciones con motivo obligatorio (UXD-09).",
    states: [
      normal,
      { id: "mes", label: "Actividad del mes", steps: [{ click: "Mes", role: "radio" }] },
      { id: "editar", label: "Editando rol y alcance", steps: [{ click: "Editar" }] },
      {
        id: "avanzadas",
        label: "Opciones avanzadas",
        steps: [{ click: "Editar" }, { expand: "Opciones avanzadas" }],
      },
      { id: "confirmar", label: "Confirmar suspensión", steps: [{ click: "Suspender" }] },
      readOnly,
      PERSONA_STATES.find((state) => state.id === "solo-lectura")!,
      loading,
      failing,
      offline,
    ],
  },
  {
    id: "usuarios-ficha-dueno",
    title: "Usuarios · Único Dueño activo",
    path: `/account/users/${demoMembershipId("owner", "polar")}`,
    review:
      "Titular y único Dueño: rol y acceso sin cambios desde aquí, con la razón visible antes de intentar (UXD-09).",
    states: [normal],
  },
  {
    id: "usuarios-ficha-suspendido",
    title: "Usuarios · Usuario suspendido",
    path: `/account/users/${demoIds.membership(8)}`,
    review:
      "Asociación suspendida: «Reactivar» y «Finalizar asociación» con confirmación (UXD-09).",
    states: [
      normal,
      {
        id: "finalizar",
        label: "Confirmar finalización",
        steps: [{ click: "Finalizar asociación" }],
      },
    ],
  },
  {
    id: "configuracion-cuenta-modelo",
    title: "Configuración de cuenta · Frecuencias por modelo",
    path: "/account",
    review:
      "Valores de fábrica, de cuenta y de cada máquina del modelo; consulta y edición según rol.",
    states: [normal, readOnly, PERSONA_STATES.find((state) => state.id === "solo-lectura")!].map(
      (state) => ({
        ...state,
        steps: [
          { click: "Componentes y frecuencias" },
          { select: "Modelo", value: "50000000-0000-4000-8000-000000000001" },
        ],
      }),
    ),
  },
  {
    id: "sync-local-queue",
    section: "maintenance",
    title: "Cola local · Sin conexión y conflicto",
    path: "/",
    storybook: "mantenimiento-cola-local--sin-conexion",
    review:
      "Consulta local, conflicto identificado y sincronizar deshabilitado con motivo; sin acciones que requieran servidor.",
    states: [normal],
  },
  {
    id: "route-download-preview",
    section: "maintenance",
    title: "Descargar mi ruta · confirmación",
    path: "/maintenance/work-orders?view=assigned",
    review:
      "Técnico: En atención primero, luego fecha, prioridad e id; reservas ajenas excluidas de cantidad y espacio antes de confirmar.",
    states: [
      {
        id: "tecnico",
        label: "Técnico · ruta del día",
        demo: { persona: "technician" },
        steps: [{ click: "Ver mi ruta" }],
      },
    ],
  },
  ...[
    "confirmacion",
    "lista",
    "descargadas-sin-red",
    "desactualizada",
    "vencida",
    "parcial",
    "en-curso",
    "no-caben",
    "reservada",
    "sin-conexion",
    "modo-lectura",
  ].map((state): ReviewRoute => ({
    id: `route-download-${state}`,
    section: "maintenance",
    title: `Descargar ruta · ${state}`,
    path: "Storybook",
    storybook: `mantenimiento-descarga-de-ruta--${state}`,
    review:
      "Cantidad y cuota legibles; estado individual de cada orden y progreso, sin ocultar exclusiones ni fallos.",
    states: [normal],
  })),
  {
    id: "machine-record",
    title: "Ficha de máquina",
    path: "/machines/c0000000-0000-4000-8000-000000000001",
    review: "UXD-04: condición con valores y fechas, administración en línea y cinco pestañas.",
    states: [
      { ...normal, focusAfterSteps: "main h1" },
      { ...readOnly, focusAfterSteps: "main h1" },
      {
        id: "carga",
        label: "Cargando ficha",
        capture: "loading",
        equipmentRequestState: {
          path: "machines/c0000000-0000-4000-8000-000000000001/status",
          state: "loading",
        },
      },
      {
        id: "error",
        label: "Error con folio",
        equipmentRequestState: {
          path: "machines/c0000000-0000-4000-8000-000000000001/status",
          state: "error",
        },
      },
      {
        id: "offline",
        label: "Sin conexión",
        equipmentRequestState: {
          path: "machines/c0000000-0000-4000-8000-000000000001/status",
          state: "offline",
        },
      },
      { id: "vacio", label: "Condición sin registro", demo: { scenario: "empty" } },
      {
        id: "edicion",
        label: "Editar máquina",
        steps: [{ click: "Editar máquina", role: "button" }],
      },
    ],
  },
  {
    id: "machine-record-history",
    title: "Ficha de máquina · Historial",
    path: "/machines/c0000000-0000-4000-8000-000000000001",
    review:
      "Movimientos, ubicación, propiedad, mantenimientos, tickets y auditoría filtrados por máquina.",
    states: ["Movimientos", "Ubicación", "Propiedad", "Mantenimientos", "Tickets", "Auditoría"].map(
      (name, index) => ({
        id: ["movimientos", "ubicacion", "propiedad", "mantenimientos", "tickets", "auditoria"][
          index
        ]!,
        label: name,
        steps: [
          { click: "Historial", role: "tab" },
          { click: name, role: "radio" },
        ],
      }),
    ),
  },
  {
    id: "work-orders-filtered",
    section: "maintenance",
    title: "Órdenes filtradas",
    path: "/maintenance/work-orders?view=assigned&state=completed",
    review:
      "Filtros compactos y desplegables; estado seleccionado coherente con los resultados y filtros aplicados por servidor.",
    states: [normal],
  },
  {
    id: "machine-from-maintenance",
    section: "maintenance",
    title: "Ficha de máquina desde mantenimiento",
    path: "/machines/c0000000-0000-4000-8000-000000000001",
    review:
      "Enlace directo autorizado: expediente seleccionado y enfocado; navegación activa en Máquinas, sin drawer ni modal.",
    states: [
      { ...normal, focusAfterSteps: "main h1" },
      {
        id: "tecnico",
        label: "Técnico",
        demo: { persona: "technician" },
        focusAfterSteps: "main h1",
      },
      {
        id: "solo-lectura",
        label: "Solo lectura",
        demo: { persona: "readonly" },
        focusAfterSteps: "main h1",
      },
      {
        id: "administrador",
        label: "Administrador de sucursal",
        demo: { persona: "admin" },
        focusAfterSteps: "main h1",
      },
    ],
  },
  {
    id: "ticket-with-order",
    section: "maintenance",
    title: "Ticket con orden de trabajo",
    path: "/maintenance/tickets/70000000-0000-4000-8000-000000000385",
    review: "Enlace a la orden en la cabecera y tarjeta con el técnico y el folio.",
    states: [normal],
  },
  {
    id: "ticket-order-origin",
    section: "maintenance",
    title: "Ticket desde orden",
    path: "/maintenance/tickets/70000000-0000-4000-8000-000000000384?fromOrder=10000000-0000-4000-8000-0000000007d0",
    review:
      "Tickets activo, breadcrumbs del ticket, referencia a la orden de procedencia y enlace de regreso validado.",
    states: [normal],
  },
  ...[
    { id: "ui-wo-01", title: "UI-WO-01 · Órdenes de trabajo", path: "/maintenance/work-orders" },
    {
      id: "work-order-no-source",
      title: "Asignar técnico · elegir origen",
      path: "/maintenance/work-orders/new",
    },
    {
      id: "work-order-assign",
      title: "Asignar técnico desde ticket",
      path: "/maintenance/work-orders/new?sourceType=ticket&sourceId=70000000-0000-4000-8000-000000000384",
    },
    {
      id: "work-order-detail",
      title: "Orden · Definición y estados",
      path: "/maintenance/work-orders/10000000-0000-4000-8000-0000000007d0",
    },
  ].map((route): ReviewRoute => ({
    ...route,
    section: "maintenance",
    review:
      route.id === "ui-wo-01"
        ? "UXD-23: Lista y Tablero agrupados por avance real; urgencias e incidencias en cada orden, cierre conforme separado del seguimiento y correcciones registradas sin presuponer resultado. Anuladas aparte. Filtros comunes y conteos del conjunto cargado; carril horizontal contenido y accesible."
        : "Qué revisar: responsable elegible, checklist y procedimiento congelados, piezas previstas y motivos de acciones bloqueadas. Consulta sin controles de escritura; filas compactas, conteo y Cargar más; filtros explícitos y origen guiado.",
    states: [
      ...(route.id === "ui-wo-01"
        ? [
            ...PERSONA_STATES.map((state) => ({
              ...state,
              demo: { ...state.demo, maintenance: "operation" as const },
            })),
            {
              id: "tablero",
              label: "Tablero con responsables y fechas variados",
              demo: { maintenance: "operation" as const },
              steps: [{ click: "Tablero", role: "radio" as const }],
            },
          ]
        : PERSONA_STATES),
      route.id === "work-order-no-source"
        ? { id: "cargando", label: "Guía de origen con red lenta", demo: { network: "slow" } }
        : loading,
      failing,
      offline,
      readOnly,
      { id: "vacio", label: "Sin órdenes o técnicos", demo: { maintenance: "empty" } },
      { id: "deshabilitado", label: "Módulo deshabilitado", demo: { maintenance: "disabled" } },
    ],
  })),
  ...(["lista", "bloques"] as const).map((view): ReviewRoute => ({
    id: `work-orders-followup-${view === "lista" ? "list" : "board"}`,
    section: "maintenance",
    title: `UXD-23 · Avance de órdenes · ${view === "lista" ? "Lista" : "Tablero"}`,
    path: `/maintenance/work-orders?view=assigned&vista=${view}`,
    review:
      "Todos los estados reales se conservan: pendientes de iniciar, en atención, con seguimiento, cierre conforme y correcciones registradas; anuladas aparte. No conforme nunca se presenta como satisfactorio. El carril indica continuación sin desbordar la página y cada tarjeta tiene Ver orden.",
    states: [
      {
        id: "normal",
        label: "Seguimiento con revisión registrada",
        demo: { maintenance: "operation" },
      },
    ],
  })),
  ...[
    { id: "ui-tkt-01", title: "UI-TKT-01 · Reportar una falla", path: "/maintenance/tickets/new" },
    {
      id: "ui-tkt-02",
      title: "UI-TKT-02 · Detalle del ticket",
      path: "/maintenance/tickets/70000000-0000-4000-8000-000000000384",
    },
    { id: "tickets-list", title: "Tickets de mantenimiento", path: "/maintenance/tickets" },
  ].map((route): ReviewRoute => ({
    ...route,
    section: "maintenance",
    review:
      route.id === "ui-tkt-01"
        ? "Un selector buscable de máquina con teclado; secciones Máquina, Falla y Fotos, ayuda junto al control de evidencia y formulario de ancho legible con resumen auxiliar en escritorio."
        : "UXD-07: tabla adaptable, filtros conservados, KPI del ámbito, prioridad y estado con texto, evidencia privada y acciones por permiso.",
    states: [
      normal,
      ...(route.id === "ui-tkt-01"
        ? [
            {
              id: "con-maquina",
              label: "Máquina elegida y fotos",
              steps: [
                { fill: "Máquina", value: "ICE24-MTY-0001", role: "combobox" as const },
                { click: "ICE24-MTY-0001 · Despachadora Juárez", role: "option" as const },
              ],
            },
          ]
        : []),
      ...PERSONA_STATES,
      route.id === "ui-tkt-01"
        ? {
            ...loading,
            steps: [
              { fill: "Máquina", value: "ICE24-MTY-0001", role: "combobox" as const },
              { click: "ICE24-MTY-0001 · Despachadora Juárez", role: "option" as const },
            ],
          }
        : loading,
      failing,
      offline,
      readOnly,
      { id: "vacio", label: "Sin tickets", demo: { maintenance: "empty" } },
      { id: "deshabilitado", label: "Módulo deshabilitado", demo: { maintenance: "disabled" } },
    ],
  })),
  {
    id: "maintenance-parts",
    section: "maintenance",
    title: "Insumos y refacciones",
    path: "/maintenance/parts",
    review:
      "Piezas utilizadas por máquina, sucursal y fecha. Distinguir las instaladas de las pendientes de revisión.",
    states: [
      normal,
      { id: "vacio", label: "Sin piezas", demo: { maintenance: "empty" } },
      readOnly,
      failing,
      offline,
    ],
  },
  {
    id: "machine-record-components-installation",
    title: "Ficha de máquina · Instalación",
    path: "/machines/c0000000-0000-4000-8000-000000000001",
    review: "Detalle con fecha, lote y enlace a la orden aprobada.",
    states: [
      {
        id: "normal",
        label: "Historial",
        steps: [
          { click: "Componentes", role: "tab" },
          { click: "Ver detalle de Lámpara ultravioleta de 40 W" },
        ],
      },
    ],
  },
  {
    id: "ui-wo-pending-installation",
    section: "maintenance",
    title: "Instalación pendiente de revisión",
    path: "/maintenance/work-orders/10000000-0000-4000-8000-0000000007d5/review",
    review: "El aviso distingue el cierre de la aprobación.",
    states: [normal],
  },
  {
    id: "ui-wo-installed-part",
    section: "maintenance",
    title: "Ejecución · Refacción utilizada",
    path: "/maintenance/work-orders/10000000-0000-4000-8000-0000000007d3/execute",
    review: "El técnico debe seleccionar el componente y marcar la instalación.",
    states: [
      {
        id: "normal",
        label: "Pieza vinculada",
        demo: { persona: "technician" },
        steps: [
          { click: "Agregar refacción" },
          { select: "Componente del catálogo", value: demoIds.catalog(4) },
          { click: "Se instaló en el equipo", role: "checkbox" },
        ],
      },
    ],
  },
  ...[
    {
      id: "ui-wo-02",
      title: "Ejecutar orden",
      path: "/maintenance/work-orders/10000000-0000-4000-8000-0000000007d3/execute",
    },
    {
      id: "ui-wo-03",
      title: "Revisar cierre",
      path: "/maintenance/work-orders/10000000-0000-4000-8000-0000000007d3/close",
    },
    {
      id: "ui-wo-04",
      title: "Revisión de la ejecución",
      path: "/maintenance/work-orders/10000000-0000-4000-8000-0000000007d4/review",
    },
  ].map((route): ReviewRoute => ({
    ...route,
    section: "maintenance",
    review:
      "Checklist y evidencia según la definición congelada; faltantes enlazados, cierre validado en servidor y correcciones versionadas con motivo.",
    states: [
      ...PERSONA_STATES,
      loading,
      failing,
      offline,
      readOnly,
      { id: "vacio", label: "Sin ejecución", demo: { maintenance: "empty" } },
    ],
  })),
  ...["pendiente", "confirmada", "dictado"].map((state): ReviewRoute => ({
    id: "field-" + state,
    section: "maintenance",
    title: state === "dictado" ? "Dictado de notas" : "Firma de quien recibe · " + state,
    path: "Storybook · Firma y dictado",
    storybook: "field-controls--" + state,
    review:
      "Confirmación de recepción con puesto, dibujo opcional y aviso de privacidad del dictado.",
    states: [normal],
  })),
  ...[
    "disponible",
    "sin-conexion",
    "fotos-pendientes",
    "almacenamiento-lleno",
    "error",
    "matriz-de-estados",
  ].map((state): ReviewRoute => ({
    id: `offline-work-${state}`,
    section: "maintenance",
    title: `Trabajo local · ${state}`,
    path: "Storybook · Trabajo sin conexión",
    storybook: `maintenance-offline-work--${state}`,
    review:
      "Qué revisar: distinguir copia local de cierre confirmado, fotos pendientes, falta de espacio y error; contraste y lectura a 375 px.",
    states: [normal],
  })),
  {
    id: "uxd25-guided-execution",
    section: "maintenance",
    title: "Ejecución guiada · definición ficticia",
    path: "/maintenance/work-orders/10000000-0000-4000-8000-0000000007d3/execute",
    review:
      "Cuatro apartados según la definición congelada, sin respuestas premarcadas; controles de campo, progreso, faltantes y barra persistente. El recorrido de guardado, anomalía, evidencia y trabajo sin conexión se comprueba en E2E.",
    states: [
      {
        id: "vacia",
        label: "Técnico · sin respuestas",
        demo: { persona: "technician", maintenance: "guided" },
      },
    ],
  },
  {
    id: "offline-work-editor",
    section: "maintenance",
    title: "Editor de orden descargada",
    path: "/maintenance/work-orders/10000000-0000-4000-8000-0000000007d3/execute",
    review:
      "Qué revisar: regreso superior a órdenes y sincronización con separación, folio/máquina visibles, botones de 44 px y checklist/fotos. La recarga sin red, actualización automática de caché y guardado se verifican en E2E.",
    states: [
      {
        id: "descargada",
        label: "Técnico con descarga real",
        demo: { persona: "technician" },
        steps: [
          { click: "Descargar para trabajar sin conexión" },
          { click: "Abrir orden descargada", role: "link" },
        ],
      },
    ],
  },
  ...["UI-SYNC-01"].map((screen): ReviewRoute => ({
    id: screen.toLowerCase(),
    section: "maintenance",
    title: `${screen} · Centro de sincronización`,
    path: `/maintenance/synchronization`,
    review:
      "Qué revisar: versión del dispositivo y servidor, motivo obligatorio, confirmación y versiones originales conservadas; el técnico consulta y el administrador resuelve.",
    states: [
      normal,
      loading,
      failing,
      offline,
      readOnly,
      { id: "vacio", label: "Sin actividades", demo: { maintenance: "empty" } },
      {
        id: "sin-permiso",
        label: "Permiso revocado",
        demo: { persona: "technician", maintenance: "revoked" },
      },
      {
        id: "pendiente",
        label: "Fotos pendientes",
        demo: { persona: "technician", maintenance: "pending" },
        queuedWorkOrder: true,
      },
      {
        id: "cola-sin-red",
        label: "Cola local sin conexión",
        demo: { persona: "technician", maintenance: "pending" },
        queuedWorkOrder: true,
        offlineAfterQueue: true,
      },
      {
        id: "conflicto",
        label: "Comparar versiones",
        demo: { maintenance: "review-conflict" },
        steps: [{ click: "OT-000004 · Revisar conflicto" }],
      },
      {
        id: "tecnico",
        label: "Consulta del técnico",
        demo: { persona: "technician", maintenance: "review-conflict" },
        steps: [{ click: "OT-000004 · Revisar conflicto" }],
      },
    ],
  })),
  ...["administrador", "tecnico", "resuelta"].map((state): ReviewRoute => ({
    id: `sync-comparison-${state}`,
    section: "maintenance",
    title: `Comparador de sincronización · ${state}`,
    path: "/",
    storybook: `mantenimiento-sincronización--${state}`,
    review: "Diferencias legibles, formulario de resolución explícito y versiones conservadas.",
    states: [normal],
  })),
  ...["calendar", "list"].map((view): ReviewRoute => ({
    id: view === "calendar" ? "ui-mnt-01" : "ui-mnt-02",
    section: "maintenance",
    title:
      view === "calendar"
        ? "UI-MNT-01 · Calendario de mantenimiento"
        : "UI-MNT-02 · Actividades de mantenimiento",
    path: `/maintenance?view=${view}`,
    review:
      "Qué revisar: Próxima, Vencida y Crítica se entienden por texto; filtros se conservan en URL; el técnico solo ve su ámbito y los atrasos siguen visibles.",
    states: [
      normal,
      ...(view === "calendar"
        ? [
            {
              id: "administrador",
              label: "Administrador de sucursal",
              demo: { persona: "admin" as const },
            },
            { id: "solo-lectura", label: "Solo lectura", demo: { persona: "readonly" as const } },
            { id: "dia", label: "Agenda del día", steps: [{ click: "Día" }] },
          ]
        : []),
      loading,
      failing,
      offline,
      readOnly,
      { id: "vacio", label: "Sin actividades", demo: { maintenance: "empty" } },
      {
        id: "sin-permiso",
        label: "Permiso revocado",
        demo: { persona: "technician", maintenance: "revoked" },
      },
      { id: "tecnico", label: "Técnico", demo: { persona: "technician" } },
    ],
  })),
  {
    id: "maintenance-linked-orders",
    section: "maintenance",
    title: "Actividades con orden vinculada",
    path: "/maintenance?view=list&due=overdue",
    review: "La crítica y la vencida muestran su responsable y un único acceso a cada orden.",
    states: [{ id: "normal", label: "Órdenes visibles", demo: { maintenance: "operation" } }],
  },
  {
    id: "maintenance-overdue",
    section: "maintenance",
    title: "Actividades vencidas desde Resumen",
    path: "/maintenance?view=list&due=overdue",
    review: "Los atrasos aparecen sin filtro de próximos 7 días y no desaparecen al recalcular.",
    states: [normal],
  },
  {
    id: "acceso-panel",
    title: "Acceso · Panel de marca",
    path: "/",
    storybook: "pantallas-acceso--panel-legible",
    review:
      "El texto del panel queda siempre sobre la diagonal azul, sin recuadro, con contraste de texto e iconos.",
    anonymous: true,
    states: [{ id: "normal", label: "Panel legible" }],
  },
  {
    id: "acceso",
    title: "Inicio de sesión",
    path: "/",
    review:
      "Claridad del acceso y del enlace al modo demo; textos y lista de seguridad legibles sobre la diagonal azul en todas las resoluciones.",
    anonymous: true,
    states: [{ id: "normal", label: "Sin sesión" }],
  },
  {
    id: "contexto",
    title: "Selector de cuenta",
    path: "/access/context",
    review: "Se entiende en qué cuenta y con qué rol se va a trabajar.",
    states: [normal, failing],
  },
  {
    id: "shell",
    title: "Shell y menú por rol",
    path: "/notifications",
    review:
      "Cada rol ve solo sus destinos (escritorio: barra lateral; tableta: botón Menú; móvil: barra inferior con «Más»). Nadie ve un enlace que al abrirlo diga «sin permiso».",
    states: [
      ...PERSONA_STATES,
      { id: "lectura", label: "Dueño · cuenta en modo lectura", demo: { mode: "READ_ONLY" } },
      { id: "error", label: "Menú no disponible (error del servicio)", demo: { network: "error" } },
    ],
  },
  {
    id: "ayuda-navegacion",
    title: "Navegación y ayuda de Órdenes",
    path: "/maintenance/work-orders",
    review: "El menú señala Órdenes y la guía ofrece acciones según el rol.",
    states: [
      {
        id: "tecnico",
        label: "Técnico",
        demo: { persona: "technician", maintenance: "operation" },
        steps: [{ click: "¿Cómo funciona?" }],
        readyAfterSteps: ".shell-guide",
      },
      {
        id: "consulta",
        label: "Solo lectura",
        demo: { persona: "readonly", maintenance: "operation" },
        steps: [{ click: "¿Cómo funciona?" }],
        readyAfterSteps: ".shell-guide",
      },
    ],
  },
  {
    id: "sanitario-bitacora",
    title: "Control sanitario · Bitácora",
    path: "/sanitario/bitacora",
    review: "Datos ficticios, ejemplo cada cuatro días, filtros y acceso a la ficha.",
    states: [normal, readOnly],
  },
  {
    id: "sanitario-ot",
    title: "Control sanitario · Orden de sanitización",
    path: `/maintenance/work-orders/${demoIds.job(2014)}`,
    review: "La orden de ejemplo enlaza directamente a su ficha y evidencia.",
    states: [normal],
  },
  {
    id: "sanitario-orden",
    title: "Control sanitario · Registro vinculado",
    path: "/sanitario/bitacora/sanitizacion-015",
    review: "La ficha enlaza a la orden que contiene la evidencia.",
    states: [normal],
  },
  {
    id: "sanitario-lectura",
    title: "Control sanitario · Lecturas de abastecimiento",
    path: "/sanitario/bitacora/lectura-ICE24-MTY-0001",
    review: "Cuatro parámetros con límites y fuentes de ejemplo.",
    states: [normal],
  },
  {
    id: "sanitario-analisis",
    title: "Control sanitario · Análisis de agua y hielo",
    path: "/sanitario/analisis",
    review: "Semáforo de comparación con texto y color.",
    states: [normal],
  },
  {
    id: "sanitario-informe",
    title: "Control sanitario · Informe de laboratorio",
    path: "/sanitario/analisis/muestra-ICE24-MTY-0004",
    review: "Resultado de agua envasada, cita y seguimiento.",
    states: [normal],
  },
  {
    id: "sanitario-verificaciones",
    title: "Control sanitario · Verificaciones y acciones",
    path: "/sanitario/verificaciones",
    review: "Acciones abiertas y cerradas, con sus sucursales.",
    states: [normal],
  },
  {
    id: "sanitario-hallazgo",
    title: "Control sanitario · Hallazgo",
    path: "/sanitario/verificaciones/revision-ICE24-MTY-0002",
    review: "Hallazgo cerrado, responsable y evidencia.",
    states: [normal],
  },
  {
    id: "ejemplos-interfaz",
    title: "Ejemplos de interfaz",
    path: "/plantillas",
    review: "Índice de ejemplos con datos ficticios, disponible solo en Demo.",
    states: [normal],
  },
  {
    id: "selector-contexto",
    title: "Selector de contexto",
    path: "/files",
    review:
      "La barra superior siempre dice cuenta, rol, sucursal y máquina. Al abrir el selector solo aparecen las cuentas, sucursales y máquinas a las que ese rol tiene acceso; en móvil se abre desde abajo. Si se pierde un acceso, la pantalla lo explica.",
    states: [
      { id: "cerrado", label: "Dueño · todas las sucursales" },
      {
        id: "con-foco",
        label: "Dueño · sucursal y máquina elegidas",
        demo: {
          focus: {
            branchId: DEMO_ACCOUNTS.polar.branches[0]!.id,
            machineId: DEMO_ACCOUNTS.polar.machines[0]!.id,
          },
        },
      },
      { id: "abierto", label: "Dueño · selector abierto", openContextSelector: true },
      {
        id: "administrador",
        label: "Administrador de sucursal · selector abierto",
        demo: { persona: "admin" },
        openContextSelector: true,
      },
      {
        id: "tecnico",
        label: "Técnico · selector abierto",
        demo: { persona: "technician" },
        openContextSelector: true,
      },
      {
        id: "acceso-perdido",
        label: "Administrador · perdió acceso a la sucursal elegida",
        demo: {
          persona: "admin",
          focus: { branchId: DEMO_ACCOUNTS.polar.branches[1]!.id, machineId: null },
        },
      },
      {
        id: "lectura",
        label: "Cuenta en modo lectura · selector abierto",
        demo: { mode: "READ_ONLY" },
        openContextSelector: true,
      },
      {
        id: "error",
        label: "Error del servicio · selector abierto",
        demo: { network: "error" },
        openContextSelector: true,
      },
    ],
  },
  {
    id: "maquinas",
    title: "Máquinas",
    path: "/machines",
    review:
      "UXD-03: lista y bloques con mantenimiento y tickets, filtros por texto/sucursal/estado y alcance por rol; Solicitudes conserva su flujo.",
    states: [
      normal,
      { id: "bloques", label: "Tarjetas", steps: [{ click: "Tarjetas", role: "radio" }] },
      {
        id: "carga",
        label: "Cargando",
        capture: "loading",
        equipmentRequestState: { path: "machines/overview", state: "loading" },
      },
      { id: "vacio", label: "Sin máquinas", demo: { scenario: "empty" } },
      {
        id: "error",
        label: "Error con folio",
        equipmentRequestState: { path: "machines/overview", state: "error" },
      },
      {
        id: "offline",
        label: "Sin conexión",
        equipmentRequestState: { path: "machines/overview", state: "offline" },
      },
      { id: "administrador", label: "Administrador de sucursal", demo: { persona: "admin" } },
      { id: "solo-lectura", label: "Solo lectura", demo: { persona: "readonly" } },
      { id: "tecnico", label: "Técnico", demo: { persona: "technician" } },
      readOnly,
      { id: "solicitudes", label: "Solicitudes", steps: [{ click: "Solicitudes" }] },
      { id: "panel-demo", label: "Panel Demo abierto", openDemoPanel: true },
    ],
  },
  {
    id: "sucursales",
    title: "Sucursales",
    path: "/branches",
    review:
      "UXD-30. Filtros compactos, indicadores del alcance autorizado y filas ordenables con un acceso a la ficha.",
    states: [
      normal,
      loading,
      failing,
      offline,
      readOnly,
      { id: "vacio", label: "Sin sucursales", demo: { scenario: "empty" } },
      { id: "administrador", label: "Administrador de sucursal", demo: { persona: "admin" } },
      { id: "tecnico", label: "Técnico", demo: { persona: "technician" } },
      { id: "solo-lectura", label: "Solo lectura", demo: { persona: "readonly" } },
    ],
  },
  {
    id: "sucursales-bloques",
    title: "Sucursales · Tarjetas",
    path: "/branches?vista=bloques",
    review:
      "Tarjetas con ciudad, responsable, estado, equipos totales y fuera de servicio. El nombre y Ver sucursal comparten un enlace.",
    states: [
      normal,
      { id: "administrador", label: "Administrador de sucursal", demo: { persona: "admin" } },
    ],
  },
  {
    id: "sucursales-alta",
    title: "Sucursales · Alta",
    path: "/branches/new",
    review: "Antes del alta, comparar la mensualidad y la parte proporcional en la demo.",
    states: [
      normal,
      {
        id: "mapa",
        label: "Mapa sin pin",
        steps: [{ click: "Mostrar mapa" }],
        readyAfterSteps: ".branch-map-tools .branches-actions",
      },
      {
        id: "mapa-error",
        label: "Mapa no disponible",
        steps: [{ click: "Mostrar mapa" }],
        readyAfterSteps: ".branch-map [role=alert]",
      },
      { id: "prueba", label: "Estimación al contratar", demo: { account: "bajio" } },
      loading,
      failing,
      offline,
      readOnly,
      { id: "sin-permiso", label: "Administrador sin permiso de alta", demo: { persona: "admin" } },
    ],
  },
  {
    id: "sucursales-detalle",
    title: "Sucursales · Detalle",
    path: `/branches/${DEMO_ACCOUNTS.polar.branches[0]!.id}`,
    review:
      "Datos visibles, máquinas, próximos mantenimientos y edición sin perder cambios ante conflicto.",
    states: [
      normal,
      {
        id: "mapa",
        label: "Pin fijo",
        steps: [{ click: "Mostrar mapa" }],
        readyAfterSteps: ".branch-pin",
      },
      {
        id: "mapa-edicion",
        label: "Ajuste del pin",
        steps: [
          { click: "Editar" },
          { click: "Mostrar mapa" },
          { click: "Colocar pin en el centro" },
        ],
        readyAfterSteps: ".branch-pin",
      },
      {
        id: "mapa-ampliado",
        label: "Mapa ampliado",
        steps: [{ click: "Mostrar mapa" }, { click: "Ampliar mapa" }],
        readyAfterSteps: ".branch-map-dialog .branch-pin",
      },
      {
        id: "mapa-edicion-ampliado",
        label: "Mapa ampliado en edición",
        steps: [
          { click: "Editar" },
          { click: "Mostrar mapa" },
          { click: "Colocar pin en el centro" },
          { click: "Ampliar mapa" },
        ],
        readyAfterSteps: ".branch-map-dialog .branch-pin",
      },
      loading,
      failing,
      offline,
      readOnly,
      {
        id: "vacio",
        label: "Sin máquinas ni mantenimientos",
        demo: { scenario: "empty", maintenance: "empty" },
      },
      { id: "administrador", label: "Administrador de sucursal", demo: { persona: "admin" } },
      { id: "edicion", label: "Editar datos", steps: [{ click: "Editar" }] },
      {
        id: "conflicto",
        label: "Conflicto con borrador conservado",
        demo: { scenario: "conflict" },
        steps: [
          { click: "Editar" },
          { fill: "Nombre", value: "Centro con nombre actualizado" },
          { click: "Guardar cambios" },
        ],
      },
    ],
  },
  {
    id: "sucursales-pendiente",
    title: "Sucursales · Ubicación pendiente",
    path: `/branches/${DEMO_ACCOUNTS.polar.branches[1]!.id}`,
    review: "Cumbres conserva sus máquinas y su código postal sin coordenadas.",
    states: [normal],
  },
  {
    id: "configuracion-cuenta",
    title: "Configuración de cuenta",
    path: "/account",
    review:
      "Mi cuenta, usuarios, transferencias y componentes; el Administrador de sucursal no la ve en el menú.",
    states: [
      normal,
      { id: "solo-lectura", label: "Solo lectura (Auditor)", demo: { persona: "readonly" } },
      { id: "administrador", label: "Administrador de sucursal", demo: { persona: "admin" } },
    ],
  },
  {
    id: "administracion-ice24",
    title: "Administración ICE24",
    path: "/ice24",
    review: "Solo personal ICE24: catálogos, validaciones, cuentas y panel.",
    states: [
      ...iaStates,
      ...iaDenied,
      { id: "ice24", label: "Operador ICE24", demo: { persona: "ice24" } },
      { id: "dueno", label: "Dueño (sin permiso)" },
    ],
  },
  {
    id: "resumen-pendientes",
    title: "Resumen · Todas las máquinas que requieren atención",
    path: "/summary?pendientes=todos",
    review: "Todas las causas por máquina, sin duplicar equipos. Urgentes antes de Próximas.",
    states: [
      normal,
      { id: "sucursal", label: "Administrador de sucursal", demo: { persona: "admin" } },
    ],
  },
  {
    id: "resumen",
    title: "Resumen de la cuenta",
    path: "/summary",
    review:
      "Tablero operativo con cinco indicadores enlazados, gráficas con tablas equivalentes, máquinas que requieren atención (Urgentes/Próximas), tareas por urgencia y vista rápida enlazada; sin totales parciales.",
    states: [
      { ...normal, demo: { maintenance: "operation" } },
      {
        id: "un-registro",
        label: "Operación con un registro",
        demo: { maintenance: "operation-single" },
      },
      {
        id: "pocos-registros",
        label: "Operación con pocos registros",
        demo: { maintenance: "operation-small" },
      },
      {
        id: "anuncio-enterado",
        label: "Confirmación de alerta en el producto",
        demo: { maintenance: "alert-announcement" },
        steps: [{ click: "Marcar enterado" }],
      },
      ...PERSONA_STATES.map((state) => ({
        ...state,
        demo: { ...state.demo, maintenance: "operation" as const },
      })),
      { ...readOnly, demo: { ...readOnly.demo, maintenance: "operation" } },
      { ...loading, demo: { ...loading.demo, maintenance: "operation" } },
      { ...failing, demo: { ...failing.demo, maintenance: "operation" } },
      { ...offline, demo: { ...offline.demo, maintenance: "operation" } },
      { id: "vacio", label: "Operación sin registros", demo: { maintenance: "operation-empty" } },
      { id: "sin-tareas", label: "Módulo activo sin tareas", demo: { maintenance: "empty" } },
      {
        id: "modulo-deshabilitado",
        label: "Módulo deshabilitado",
        demo: { maintenance: "disabled" },
      },
    ],
  },
  {
    id: "avisos",
    title: "Avisos",
    path: "/notifications",
    review:
      "Orden por fecha o prioridad, lectura y atención. Las críticas siguen fijadas hasta confirmar Enterado.",
    states: [
      normal,
      {
        id: "tabla",
        label: "Tabla con alerta crítica pendiente",
        demo: { maintenance: "alert-announcement" },
        steps: [{ click: "Tabla", role: "radio" }],
        readyAfterSteps: ".alert-table",
      },
      readOnly,
      loading,
      failing,
      offline,
    ],
  },
  {
    id: "avisos-filtro",
    title: "Avisos · críticas sin enterado",
    path: "/notifications?filtro=criticas-sin-enterado",
    review:
      "Críticas sin enterado conserva pinned=true; un único grupo de filtros identifica la selección y permite volver a Todas.",
    states: [
      { id: "normal", label: "Alerta crítica fijada", demo: { maintenance: "alert-announcement" } },
    ],
  },
  {
    id: "avisos-panel",
    title: "Avisos · detalle elegido",
    path: "/notifications",
    review:
      "Desde 1280 px el detalle abre en un panel junto a la lista, con «Abrir página» y «Cerrar»; por debajo, «Ver detalle» lleva a la ruta del aviso.",
    states: [
      {
        id: "normal",
        label: "Primer «Ver detalle» (panel o ruta)",
        steps: [{ click: "Ver detalle", role: "link" }],
        readyAfterSteps: ".ids-alert__detail",
      },
    ],
  },
  {
    id: "aviso-detalle",
    title: "Detalle de aviso",
    path: `/notifications/${demoIds.notification(3)}`,
    review:
      "Migas y «Volver a avisos», acciones con jerarquía (primaria, secundaria, enlaces) y el detalle completo del aviso.",
    states: [normal, readOnly, loading, failing, offline],
  },
  {
    id: "aviso-no-disponible",
    title: "Detalle de aviso no disponible",
    path: `/notifications/${demoIds.notification(999)}`,
    review:
      "Un aviso inexistente o de otra persona dice que no está disponible y ofrece volver; nunca muestra datos.",
    states: [normal],
  },
  {
    id: "suscripcion",
    title: "Suscripción",
    path: "/subscription",
    review:
      "Comparar periodo, renovación y ejemplos por sucursal. Revisar el estado de lectura y las acciones sin cobros.",
    states: [
      normal,
      { id: "una", label: "Una sucursal con 20 máquinas", demo: { billing: "one" } },
      { id: "dos", label: "Dos sucursales", demo: { billing: "two" } },
      readOnly,
      { id: "demo", label: "Cuenta demo", demo: { account: "bajio" } },
      forbidden("technician"),
      loading,
      { id: "error", label: "Historial no disponible", demo: { scenario: "conflict" } },
      { id: "vacio", label: "Sin pagos", demo: { scenario: "empty" } },
      offline,
      { ...forbidden("admin"), id: "administrador" },
      { id: "solo-lectura", label: "Sin permiso (Solo lectura)", demo: { persona: "readonly" } },
    ],
  },
  {
    id: "auditoria",
    title: "Auditoría",
    path: "/audit",
    review:
      "Filtros agrupados en español, fecha corta y filas que abren el detalle conservando filtros y página.",
    states: [
      normal,
      forbidden("technician"),
      { ...forbidden("admin"), id: "sin-permiso-sucursal" },
      loading,
      failing,
      offline,
      readOnly,
      { id: "auditor", label: "Solo lectura (Auditor)", demo: { persona: "readonly" } },
      { id: "vacio", label: "Sin eventos", demo: { scenario: "empty" } },
    ],
  },
  {
    id: "auditoria-detalle",
    title: "Detalle de auditoría",
    path: "/audit/20000000-0000-4000-8000-000000000001?origen=%2Faudit",
    review:
      "Arriba qué ocurrió, quién, cuándo, origen y resultado; después los cambios. Los identificadores van plegados; volver restaura la lista.",
    states: [
      normal,
      {
        id: "identificadores",
        label: "Identificadores técnicos abiertos",
        steps: [{ expand: "Identificadores técnicos" }],
      },
      forbidden("technician"),
      loading,
      failing,
      offline,
      readOnly,
      { id: "no-disponible", label: "Evento no disponible", demo: { scenario: "empty" } },
    ],
  },
  {
    id: "trabajos",
    title: "Centro de trabajos",
    path: "/jobs",
    review:
      "Un trabajo fallido se identifica y se puede diagnosticar. Solo el Administrador ICE24 lo abre; los demás ven «sin permiso» si llegan por URL.",
    states: [...iaStates, ...iaDenied],
  },

  {
    id: "trabajo-detalle",
    title: "Detalle del trabajo",
    path: "/jobs/10000000-0000-4000-8000-000000000003",
    review: "Detalle por ruta, permisos y reintento auditado con versión esperada.",
    states: iaStates,
  },
  {
    id: "ice24-cuentas",
    title: "Administración ICE24 · Cuentas",
    path: "/ice24?seccion=cuentas",
    review: "Cuentas variadas con estado y fila clicable.",
    states: [iaStates[0]!, iaStates[5]!],
  },
  {
    id: "ice24-validaciones",
    title: "Administración ICE24 · Validaciones",
    path: "/ice24?seccion=validaciones",
    review: "Solicitudes en distintos estados y detalle en ruta.",
    states: [iaStates[0]!],
  },
  {
    id: "ice24-panel",
    title: "Administración ICE24 · Panel",
    path: "/ice24?seccion=panel",
    review: "Indicadores de administración al ancho del shell.",
    states: [iaStates[0]!],
  },
  {
    id: "ice24-cuenta-detalle",
    title: "Administración ICE24 · Detalle de cuenta",
    path: "/ice24/cuentas/a0000000-0000-4000-8000-000000000001",
    review: "Datos de cuenta, modo lectura y cambio de acceso.",
    states: iaStates,
  },
  {
    id: "ice24-validacion-detalle",
    title: "Administración ICE24 · Detalle de validación",
    path: "/ice24/validaciones/70000000-0000-4000-8000-000000000001",
    review: "Revisión de solicitud en su propia ruta.",
    states: [iaStates[0]!],
  },
  {
    id: "ice24-modelo-detalle",
    title: "Administración ICE24 · Detalle de modelo",
    path: "/ice24/modelos/50000000-0000-4000-8000-000000000001",
    review: "Versiones de plantilla con fila clicable.",
    states: [iaStates[0]!],
  },
  {
    id: "ice24-plantilla-detalle",
    title: "Administración ICE24 · Detalle de plantilla",
    path: "/ice24/plantillas/51000000-0000-4000-8000-000000000001",
    review: "Definición del borrador, publicación e impacto.",
    states: [iaStates[0]!, iaStates[5]!],
  },
  {
    id: "archivos",
    title: "Archivos privados",
    path: "/files",
    review:
      "La lista va primero; «Subir archivo» y «Ver detalles» abren un panel. Se entiende que no hay enlaces públicos.",
    states: [
      normal,
      readOnly,
      offline,
      loading,
      failing,
      { id: "subir", label: "Panel de carga", steps: [{ click: "Subir archivo" }] },
      { id: "detalle", label: "Panel de detalles", steps: [{ click: "Ver detalles" }] },
      {
        id: "descarga",
        label: "Descarga en la demostración",
        steps: [{ click: "Descargar" }],
        readyAfterSteps: ".file-feedback:not(:empty)",
      },
      { id: "vacio", label: "Sin archivos", demo: { scenario: "empty" } },
      { id: "tecnico", label: "Técnico", demo: { persona: "technician" } },
      { id: "solo-lectura", label: "Solo lectura", demo: { persona: "readonly" } },
      { id: "administrador", label: "Administrador de sucursal", demo: { persona: "admin" } },
    ],
  },
  {
    id: "segundo-factor",
    title: "Aplicación autenticadora",
    path: "/access/mfa",
    review: "La demostración dice que no está disponible y no ofrece un formulario que fallaría.",
    states: [normal],
  },
  {
    id: "perfil",
    title: "Perfil y seguridad",
    path: "/profile",
    review:
      "Perfil editable, rol y alcance, verificación en dos pasos, sesiones con confirmación y últimos 10 eventos propios.",
    states: [
      normal,
      { id: "edicion", label: "Editar perfil", steps: [{ click: "Editar" }] },
      loading,
      { id: "vacio", label: "Sin datos opcionales ni actividad", demo: { scenario: "empty" } },
      failing,
      offline,
      readOnly,
      { id: "tecnico", label: "Técnico", demo: { persona: "technician" } },
      { id: "solo-lectura", label: "Solo lectura", demo: { persona: "readonly" } },
      { id: "administrador", label: "Administrador de sucursal", demo: { persona: "admin" } },
    ],
  },
  ...TEMPLATE_ROUTES,
  ...BASE_COMMON_ROUTES,
  ...NAVIGATION_ROUTES,
  ...FOUNDATION_ROUTES,
  ...COMPONENT_ROUTES,
  ...DOMAIN_ROUTES,
  ...PATTERN_ROUTES,
];
