# Shell privado y navegación (F6-06, F6-07, F6-08)

Estado: implementado el 19/10/2026 ([TASK-F6-06](../tasks/task-f6-06.md), [TASK-F6-07](../tasks/task-f6-07.md)); selector de contexto el 20/10/2026 ([TASK-F6-08](../tasks/task-f6-08.md)). Fuentes: UI_UX §10, §11.1, §11.2 y §16; AppFlow FL-02, FL-11 y §5.3; ADR-025 para colores. La propuesta del 29/12/2026 combina el logo ICE24 y OS en Manrope 700, con un solo nombre accesible. Espera aprobación de Dirección (DEC-020). El 24/10/2026 la barra lateral, el encabezado y la tipografía se alinearon con la referencia aprobada (D-03, [referencia](reference/README.md)).

## Estructura

| Zona                | Escritorio (≥ 64rem)                                                                                                | Tableta (48–64rem)                    | Móvil (< 48rem)                                               |
| ------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------- |
| Barra superior      | Selector de contexto, ayuda, campana y perfil                                                                       | Añade «Abrir menú» y marca            | Selector en segunda fila                                      |
| Menú principal      | Marino liso, de 16.5rem a 4.5rem. La lista se desplaza y el pie fija el botón de contracción y la tarjeta de perfil | Cajón marino con las mismas secciones | Cajón desde «Abrir menú» o «Más»                              |
| Navegación inferior | —                                                                                                                   | —                                     | Hasta 4 destinos prioritarios + «Más» (máximo 5, UI_UX §10.3) |
| Breadcrumbs         | Ruta completa solo en páginas profundas                                                                             | Igual                                 | Regreso al padre + título (componente `Breadcrumbs` de F6-03) |

- Componentes de `@ice24/ui`: `NavItem` (`sidebar`, `bottom`), `Breadcrumbs` e `Icon`. El shell vive en `apps/private-web/src/features/navigation` (`private-shell.tsx`, `navigation.css`) porque depende del router y de la campana de avisos.
- El cajón es un `<dialog>` nativo con `showModal()`: atrapa el foco, hace inerte la página, cierra con Escape o clic en el fondo y devuelve el foco al botón que lo abrió. No se usa `Dialog` de F6-03 porque es una ventana centrada con título y pie, no un panel lateral.
- El menú cambia a `48rem` y `64rem`, con la sintaxis `width < 48rem` / `width >= 64rem`. F6-06 normalizó también los valores fuera de escala (`40rem`, `600px`, `767px`) de las pantallas de Fase 4–5.
- Banners globales de modo lectura y sin conexión (F5-15) se conservan dentro del contenido, debajo de la barra superior.

## Accesibilidad

- Enlace «Ir al contenido» como primer elemento enfocable; apunta a `main#main-content` de cada página.
- Landmarks: `header` (barra superior), `nav` «Navegación principal» (barra lateral o cajón; nunca ambos visibles), `nav` «Navegación inferior» (móvil) y el `main` de la página.
- Destino activo con `aria-current="page"` más forma (indicador), no solo color.
- Botones de icono con nombre (`aria-label`); el botón de colapsar expone `aria-expanded`.
- Foco gestionado: al cambiar de ruta en el cliente se cierra el cajón y el foco pasa al contenido; la navegación del menú es por enlaces (carga completa), de modo que el servidor recalcula el menú en cada destino.
- Áreas táctiles de 44 px como mínimo; sin desplazamiento horizontal a 375 px.

## Navegación por permisos (F6-07)

1. **Registro único** (`features/navigation/destinations.ts`): clave, ruta, etiqueta, icono, sección del menú (`group`), permiso, MFA, módulo y ubicación (`sidebar` o `bottom`).
2. **Capacidades del contexto:** el layout pide `GET session-contexts/current/capabilities`. La API evalúa cada permiso con `authorize()` de `@ice24/authorization` (membresía, contexto, cuenta suspendida, denegaciones explícitas) y responde los códigos de lectura permitidos y si la sesión tiene MFA.
3. **Filtrado en servidor:** `authorizedDestinations()` deja solo los destinos permitidos y envía al navegador únicamente `key`, `href`, `label`, `icon`, `group` y `placement`. Un destino no autorizado no se renderiza ni viaja al cliente.
4. **Acceso por URL:** cada página llama `guardDestination(clave)`. Sin permiso, la página no consulta su servicio y muestra «Sin permiso» con un folio. El BFF registra el intento con `POST session-contexts/current/navigation-denials`; la API vuelve a decidir con `authorize()` y escribe en `audit.events` (`operation = NAVIGATION_DENIED`, `result = DENIED`, actor, contexto, cuenta, correlación, destino y motivo). Si la API considera el destino autorizado, responde 409 y no audita.
5. **Fallo de capacidades:** si la API no responde, el menú lo dice («No fue posible cargar tu menú») y no se deniega ninguna página. Cada servicio sigue aplicando sus permisos, y la API sigue siendo la autoridad.

| Destino                  | Permiso                 | Ubicación | Dueño | Adm. sucursal | Técnico | Solo lectura | Operador ICE24 | Admin ICE24 |
| ------------------------ | ----------------------- | --------- | :---: | :-----------: | :-----: | :----------: | :------------: | :---------: |
| Resumen                  | `equipment.read`        | inferior  |   ✓   |       ✓       |    ✓    |      ✓       |       ✓        |      ✓      |
| Sucursales               | `equipment.read`        | lateral   |   ✓   |       ✓       |    ✓    |      ✓       |       ✓        |      ✓      |
| Máquinas                 | `equipment.read`        | inferior  |   ✓   |       ✓       |    ✓    |      ✓       |       ✓        |      ✓      |
| Avisos                   | `notifications.read`    | lateral   |   ✓   |       ✓       |    ✓    |      ✓       |       ✓        |      ✓      |
| Archivos privados        | `files.read`            | lateral   |   ✓   |       ✓       |    ✓    |      ✓       |       —        |      ✓      |
| Configuración de cuenta² | `equipment.read`        | lateral   |   ✓   |       —       |    —    |      ✓       |       ✓        |      ✓      |
| Suscripción              | `subscriptions.read`    | lateral   |   ✓   |       —       |    —    |      —       |       ✓        |      ✓      |
| Auditoría                | `audit.read`            | lateral   |   ✓   |       —       |    —    |      ✓       |       —        |      ✓      |
| Centro de trabajos       | `jobs.admin-read` + MFA | lateral   |   —   |       —       |    —    |      —       |       —        |      ✓      |
| Administración ICE24     | `equipment.admin`       | lateral   |   —   |       —       |    —    |      —       |       ✓        |      ✓      |
| Perfil                   | `identity.profile-read` | inferior¹ |   ✓   |       ✓       |    ✓    |      ✓       |       ✓        |      ✓      |

¹ Hasta cuatro destinos autorizados en la barra inferior (Resumen, Máquinas, Mantenimiento y Perfil), más «Más». La cápsula marca el icono actual.

² Además del permiso, exige un contexto de toda la cuenta (`accountWide` en las capacidades): los roles limitados a sucursal o máquina no la ven.

**Equipos en cuatro destinos** (D-03). La antigua pantalla «Cuentas y máquinas» acumulaba hasta 11 pestañas. Como en la referencia aprobada, ahora son destinos propios que reutilizan `EquipmentWorkspace` con su sección: **Máquinas** (`/machines`: máquinas y solicitudes de alta), **Sucursales** (`/branches`), **Configuración de cuenta** (`/account`: mi cuenta, usuarios, transferencias, componentes y frecuencias) y **Administración ICE24** (`/ice24`: catálogos y plantillas, validaciones, cuentas y panel). Máquinas y Sucursales tienen un filtro local por nombre, código, serie o folio, sin distinguir mayúsculas ni acentos. `/workspace` redirige a `/machines`. Al iniciar sesión, o al cambiar de cuenta sin página de regreso, se entra al primer destino permitido (el Resumen) y, si no hay ninguno, a Perfil.

La búsqueda global del encabezado (UI_UX §10.5) queda pendiente: requiere un endpoint autorizado y la decisión por rol de AppFlow pregunta 17. El indicador de sincronización de la referencia llega con el trabajo offline de la Fase 7. Mientras tanto, el aviso «Sin conexión» (`OfflineBanner`, F5-15) aparece cuando el navegador pierde la red.

**Piloto del 29/12/2026 (#180).** El menú organiza enlaces directos en General, Equipos, Mantenimiento, Control sanitario, Documentos, Administración y Demo. Solo muestra secciones con destinos autorizados. Conserva el destino activo al entrar al detalle. En escritorio la franja del logo usa la altura medida de la barra superior, incluso con el menú contraído. Cada destino visible tiene un ícono distinto y lo conserva en pestañas y accesos rápidos. Avisos comparte la consulta y el contador rojo de la campana. La preferencia de contracción se recuerda en el navegador.

**Ajuste del 30/12/2026 (#180).** El menú lateral y el cajón usan texto inverso, grupos atenuados, una marca lateral en la opción actual y foco inverso. La barra inferior sigue blanca con el ícono activo sobre la superficie de selección. El encabezado de Resumen y Mantenimiento usa un degradado vertical marino con indicadores blancos y el urgente en rojo.

**Barras de sección (#180).** Desde 75rem, con el menú abierto, `SectionTabs` oculta la barra y su espacio si todos sus destinos figuran en el menú del contexto. Se aplica a Máquinas y Solicitudes, Control sanitario, Configuración y Mantenimiento, incluido el Centro de sincronización. Mantenimiento conserva los enlaces con filtros activos. Con el menú contraído, en anchos menores o con destinos ausentes se ve la barra. Administración ICE24 conserva sus secciones locales.

En Administración, «Componentes y frecuencias» abre `/account?pestana=configuracion`. Además del acceso a Configuración, se comprueba `accountConfigurationMode` con los datos de `equipment-workspace`. Si esa consulta falla, se omite el enlace y la página conserva la barra cuando ofrece esa sección.

**Resumen** (`/summary`). La fecha, el saludo y la descripción se alinean con los indicadores, sin ícono de inicio. Solo se destaca el primer valor positivo entre actividades vencidas y avisos urgentes. «Lo que sigue» ofrece hasta tres filas entre avisos críticos sin enterado y máquinas, primero las urgentes. «Atender» despliega las acciones del aviso o abre la ficha. Ambas acciones llevan flecha y tienen un área de al menos 44 px, igual que los enlaces azules para ver las listas completas. «Ver pendientes» muestra todas las máquinas y sus causas. Siguen los accesos permitidos, los estados del inventario y una lista de hasta cinco tareas con máquina, sucursal, responsable, prioridad y fecha. «Más detalle» reúne la vista rápida y tres gráficas con tablas. La gráfica y su texto usan el total de vencidas del indicador. El detalle se abre al regresar a una fila de la vista rápida.

La tabla sale de las concesiones de las migraciones (`authz.role_permissions`) y la verifica `navigation.test.tsx` con el `authorize()` real. En una cuenta suspendida no se muestra ningún destino. En modo lectura se muestran todos los de lectura.

## Selector de contexto (F6-08)

El botón de la barra superior muestra siempre **cuenta, rol, sucursal y máquina** en dos líneas, con el icono de cuenta en un recuadro tenue: «Cuenta · Rol» arriba y «Sucursal: … · Máquina: …» abajo. Las etiquetas «Cuenta» y «Rol» son solo para lectores de pantalla; en móvil también las de sucursal y máquina, y el texto se recorta con puntos suspensivos. Abre el `Dialog` de F6-03, que en móvil es una hoja inferior.

| Parte              | Origen                                                                                         | Estados                                                                                        |
| ------------------ | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Cuenta y rol       | `GET me/contexts` y `GET session-contexts/current` (membresías activas de la identidad)        | Actual marcada (`aria-current`), «Solo lectura», cargando por opción, error de carga           |
| Sucursal y máquina | `GET session-contexts/current/focus-options`: solo lo que alcanza el ámbito del rol            | Vacío, rol sin elección (403 → «trabaja con toda la cuenta»), error de carga, aplicando        |
| Acceso perdido     | El foco guardado ya no aparece en las opciones (o el rol perdió `equipment.read`)              | Banner «Cambió tu acceso»; el shell ya muestra «Todas»; «Entendido» guarda «Todas» y se audita |
| Contexto perdido   | `GET session-contexts/current` responde 404 (membresía terminada, cuenta suspendida, revocado) | El layout redirige a `/access/context?error=lost` con el motivo                                |

Persistencia y seguridad:

- **Cuenta:** `POST /api/session-context` → API `POST session-contexts` (revoca el contexto anterior y audita `CONTEXT_ACTIVATED`). El foco de la cuenta anterior se descarta.
- **Sucursal y máquina:** `POST /api/session-context/focus` → API `POST session-contexts/current/focus`, que valida contra el ámbito del sujeto (404 si está fuera de alcance, también si es de otra cuenta) y audita `CONTEXT_FOCUS_CHANGED` en `audit.events`. Solo entonces el BFF guarda el foco en la cookie de sesión cifrada (AES-256-GCM, `HttpOnly`); una cookie alterada se descarta entera. En cada carga el shell vuelve a pedir las opciones a la API, así que un valor guardado nunca concede nada.
- **El foco no es un permiso:** cada endpoint sigue autorizando por ámbito. Hoy el foco solo se muestra; las pantallas que lo usen como filtro llegan con sus módulos.
- **Al cambiar:** la respuesta lleva `Clear-Site-Data: "cache"` y el navegador carga el destino como documento nuevo (se descartan árbol de React, caché del router y datos del contexto anterior). En otra cuenta se llega al inicio del mismo módulo si el nuevo rol puede abrirlo; si no, a su primer destino. Dentro de la misma cuenta se conserva la página.
- **Cambios sin guardar:** `useUnsavedChanges(dirty)` registra la pantalla; el selector pide confirmación («Descartar y cambiar») antes de salir. F6-11 extiende el mismo registro a la navegación interna, `beforeunload` y sesión expirada.

## Pendiente

- **Módulos habilitados por cuenta:** ICE24 los configura con ORG-004 (`identity.accounts.disabled_modules`). La API retira los permisos del módulo deshabilitado al cargar el sujeto, así que las capacidades ya llegan sin ellos y `authorizedDestinations()` no necesita otro filtro. Abrir el destino por URL muestra «Sin permiso» y se audita con motivo `action_not_granted`.
- **Búsqueda global** (UI_UX §10.5): no hay endpoint de búsqueda; la barra superior no la muestra.
- **Foco como filtro:** las pantallas aún no filtran por la sucursal o máquina elegidas (F6-09 en adelante y cada módulo).
