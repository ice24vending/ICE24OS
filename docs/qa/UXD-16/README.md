# UXD-16 · Mantenimiento confiable

Rama `codex/uxd-16-mantenimiento-confiable`, base `07b5343` de `origin/main`.
Diagnóstico de referencia: commit `76dc126`, rama `codex/revision-jefes-uxd`,
`docs/qa/revision-jefes-2026-12/README.md`. Esa rama y sus matrices no se incorporan a esta entrega.

## Comportamiento

- **N1:** Estado Vencida + Próximos 7 días conserva las ocho actividades vencidas del fixture. Los periodos relativos añaden únicamente atrasos pendientes, dentro de los demás filtros y del alcance autorizado.
- **Periodos:** Todas las fechas, Hoy, Próximos 7 días, Próximos 30 días, Este mes y Rango personalizado. Hoy/mes/rango usan la fecha civil de cada sucursal. Un rango incluye ambos días extremos y excluye atrasos fuera del rango; el formulario y la API rechazan fechas inválidas o invertidas.
- **Ventanas de 7/30 días:** desde ahora hasta la misma hora local siete/treinta días después, inclusive. Se comparan relojes civiles; un día no se interpreta como 24 horas UTC. Si la hora final se repite, ambas ocurrencias entran; si no existe por cambio horario, el corte queda antes del salto. SQL y demo comparten esa política, con pruebas de paridad en PostgreSQL.
- **Resumen y consumidores:** el KPI cuenta solo actividades pendientes futuras dentro de siete días; agregar atrasos a una lista no aumenta ese contador. La ficha de sucursal también descarta atrasos de su sección «Próximos mantenimientos», después de completar la paginación.
- **E:** tabla y selector muestran nombres. Las opciones proceden de responsables referenciados en actividades del alcance autorizado, sin depender del cursor ni del filtro de resultados y sin consultar el directorio de usuarios. Los nombres requieren una membresía activa en la misma cuenta; en otro caso aparece «Responsable no disponible».
- **N2:** contador de filtros aplicados también al plegarlos, vacío filtrado con acción para limpiar, conservación de filtros entre Lista/Calendario y cursor reiniciado al cambiar filtros o vista.
- **A:** sucursal junto a máquina, tabla compacta y acciones con texto completo. Cuando se necesita desplazamiento local, Tab revela toda la celda de la acción; también puede desplazarse la región con teclado.
- **Máquina:** búsqueda por folio/nombre, sin distinción de acentos, selección por ID, flechas, Enter, Escape, limpieza y mensaje sin coincidencias. No se envía el texto libre como identificador. Se espera la hidratación antes de habilitar este control.

## Archivos principales

- [Pantalla y filtros](../../../apps/private-web/src/features/maintenance/scheduled-screen.tsx), [buscador de máquinas](../../../apps/private-web/src/features/maintenance/machine-filter.tsx) y [estilos](../../../apps/private-web/src/features/maintenance/maintenance.css).
- [Carga de la ruta](<../../../apps/private-web/src/app/(account)/maintenance/page.tsx>) y [consumidor de sucursales](../../../apps/private-web/src/features/branches/detail-screen.tsx).
- [Contrato](../../../packages/contracts/src/private/maintenance/index.ts), [política de periodos](../../../packages/domain/src/maintenance-period.ts), [consultas de API](../../../apps/api/src/modules/maintenance/scheduling/scheduling.store.ts) y [demo](../../../apps/private-web/src/server/demo/scheduled-maintenance.ts).
- [Regresión de navegador](../../../tests/e2e/maintenance/reliable-maintenance.spec.ts), [paridad de periodos con PostgreSQL](../../../tests/integration/maintenance-periods.test.ts) y [resumen/nombres/aislamiento](../../../tests/integration/schedule-recalc.test.ts).

## Despliegue

Aplicar primero `supabase/migrations/20261201000100_uxd16_maintenance_assignee_names.sql`.
Amplía la vista de lectura con una columna nullable y no reescribe asignaciones ni historial.
Para revertir la aplicación, puede conservarse la columna adicional. Los permisos de la vista
siguen limitados a `service_role`; la API exige `maintenance.read` y aplica cuenta/sucursal/máquina.

## Verificación

Revisión del 1 de diciembre de 2026. Reloj congelado: `2026-10-20T16:00:00Z`,
Dueño / Hielo Polar del Norte / Laura Méndez; anchos 375, 390, 768, 1280, 1440 y 1920 px.
Las suites compartidas conservan sus otros tamaños, estados y roles.

| Comprobación                                                                                                                                     | Resultado                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependencias: `pnpm turbo run build --filter="@ice24/private-web^..."`                                                                           | Aprobada antes de probar la web                                                                                                                 |
| Calidad: `pnpm check`                                                                                                                            | Aprobada: formato, lint, tipos, arquitectura, infraestructura, identidad, colores, contraste, catálogo; 199 archivos y 1.484 pruebas unitarias  |
| Compilación: `pnpm build`                                                                                                                        | 14 paquetes aprobados; compilación de producción con el origen de almacenamiento local requerido por integración                                |
| Integración: `ICE24_BROWSER_TESTS=1 pnpm test:integration`                                                                                       | 24 archivos, 246 pruebas aprobadas; PostgreSQL y recorridos del navegador                                                                       |
| Regresión dirigida de UXD-16                                                                                                                     | 13 casos de navegador aprobados en los seis anchos, además de las pruebas de contrato, dominio, demo, formulario y SQL                          |
| Baselines dirigidas: `pnpm test:ui:update -- --grep 'UI-MNT\|Actividades vencidas\|Matriz · Actividades programadas\|maintenance: shared frame'` | 153 comprobaciones aprobadas; 73 PNG modificados en `tests/visual/__screenshots__`                                                              |
| Recorrido completo: `pnpm test:ui -- --workers=8`                                                                                                | 4.580 casos en 58,1 min: 4.560 aprobados, 2 intermitentes aprobados con reintento y 18 fallos de la primera ejecución; desglose y cierre debajo |
| Repetición del índice completo de fallos: `pnpm exec playwright test --last-failed --workers=3`                                                  | 18 de 18 aprobados sin reintentos en 27,3 s, con código final y entorno oficial; índice final `passed`, sin casos fallidos                      |

Las capturas y baselines se generaron en `mcr.microsoft.com/playwright:v1.62.1-noble`.
No se cambiaron tolerancias, reglas de axe ni cobertura. Los logs completos y métricas JSON
permanecen en `tmp/uxd16-*`, ignorados por Git; el gate deja su reporte en `playwright-report/`.

La ficha de sucursal final pasó además 63 casos de accesibilidad y capturas, sin actualizar
sus baselines. El recorrido global se inició antes de añadir la protección de fechas futuras
a ese consumidor: produjo 17 diferencias en sus capturas. El otro fallo fue una lectura
transitoria de dos `main` al cambiar el escenario del panel Demo y abrir Tickets. Los 18 casos
pasaron al repetir el índice completo de fallos de Playwright sobre una copia nueva del código
final en el mismo entorno oficial, sin actualizar baselines de sucursales ni alterar los tests.
No se presenta la primera ejecución global como una ejecución limpia.

Se conservaron dos incidencias intermitentes de pruebas compartidas: `document-title` en el
tablero variado de órdenes (pasó el reintento y nueve repeticiones aisladas) y recuperación de
foco al volver a la lista de plantillas (pasó el reintento; de tres repeticiones aisladas, dos
pasaron directamente y una volvió a necesitar reintento, con dos `main` transitorios durante
la navegación). No se eliminaron reglas ni aserciones para aceptarlas. La estabilidad de esos
recorridos compartidos y del cambio de escenario Demo sigue siendo una limitación; no se
presenta como corregida por UXD-16. Los reportes de la repetición final y de los 63 casos de
sucursales quedan en `tmp/uxd16-retest-report/` y `tmp/uxd16-branches-report/`, respectivamente.

Las pruebas de SQL contrastan contrato/demo con PostgreSQL en medianoche, cambio de mes,
inicio/fin del horario de verano y límites exactos. Incluyen estados críticos, pendientes,
en atención, completados y anulados; filtros combinados, aislamiento de cuenta/sucursal/máquina,
opciones de responsable independientes del cursor y resultados vacíos. El resumen se valida
por separado y una regresión de la ficha de sucursal cubre el consumidor paginado.

### Antes y después

| Hallazgo                                                                   | Resultado verificado                                                                                                                |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| N1: ocho vencidas desaparecían al añadir Próximos 7 días                   | Se conservan los mismos ocho IDs; Lista y Calendario reciben el mismo resultado                                                     |
| E: identificadores en vez de nombres y opciones dependientes de resultados | Ana Torres aparece como etiqueta y responsable; UUID solo como valor interno; fallback cuando el nombre deja de estar disponible    |
| N2: filtros plegados poco evidentes y vacío sin salida                     | Contador visible en móvil, resumen de filtros aplicados y «Limpiar filtros» junto al vacío                                          |
| A: tabla de 1083 px dentro de una región de 990 px a 1280                  | Contenido y región de 990 px; botón completo. A 768 se mantiene scroll local de 896 px dentro de 734 px y Tab revela toda la acción |
| Máquina difícil de localizar                                               | Coincidencias por folio/nombre, búsqueda sin acentos, selección por ID y operación por teclado                                      |

En los seis anchos, `document.scrollWidth` coincide con el viewport. El área de asignar mide
al menos 44 px de alto y ancho; se comprueban foco, extremos visibles sin superposición y
activación con Enter. El buscador usa texto de 16 px y borde real `#71808F` sobre blanco
(contraste 4,04:1). Estas comprobaciones complementan axe y la comparación de píxeles.

### Capturas explicativas

Se incluyen 13 PNG adicionales, dentro del máximo de 15. Las baselines obligatorias son aparte.

- Lista: [375](images/list-375.png), [390](images/list-390.png), [768](images/list-768.png), [1280](images/list-1280.png), [1440](images/list-1440.png), [1920](images/list-1920.png).
- Buscador: [390](images/search-390.png) y [1280](images/search-1280.png).
- Rango estricto y resultado: [390](images/range-390.png) y [1280](images/range-1280.png).
- [Responsable con nombre](images/responsible-1280.png), [Calendario con las ocho vencidas](images/calendar-768.png) y [vacío filtrado en móvil](images/empty-390.png).

## Alcance pendiente

La carga del calendario de ficha con más de 100 actividades y el «Hoy» de ese calendario
en sucursales de distinta zona siguen siendo tareas separadas. No se declaran resueltos aquí.
UXD-15 y los pasos posteriores no forman parte de esta rama.

Las nuevas baselines requieren la aprobación UX prevista en `docs/qa/phase-6/ui-quality.md`
antes de integrar. Esta tarea no abre PR ni hace merge.
