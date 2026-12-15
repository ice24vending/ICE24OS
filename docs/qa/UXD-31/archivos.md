# Archivos y capturas de UXD-31

## Corrección de la revisión

El commit `1aafc431` cambió [private-shell.tsx](../../../apps/private-web/src/features/navigation/private-shell.tsx) y [navigation.test.tsx](../../../apps/private-web/src/features/navigation/navigation.test.tsx). El avatar sigue disponible cuando el servidor devuelve una lista vacía de destinos y el menú no se puede cargar.

Frente a `9ed779fa`, se actualizaron 244 referencias existentes. El [detalle de la validación](README.md#capturas) explica la selección de las capturas y las 593 restauraciones.

| Proyecto      | 375 px |  768 px | 1280 px | 1440 px |   Total |
| ------------- | -----: | ------: | ------: | ------: | ------: |
| Visual        |     88 |     127 |      10 |      12 |     237 |
| Accesibilidad |      0 |       7 |       0 |       0 |       7 |
| **Total**     | **88** | **134** |  **10** |  **12** | **244** |

Las siete referencias de accesibilidad corresponden a Administración ICE24, Mantenimiento, Máquinas, Perfil, Resumen, Resumen sin actividad y Centro de trabajos en `uxd-visual-adjustments.spec.ts`.

## Implementación y pruebas

- `apps/private-web/src/app/(account)/account/page.tsx`
- `apps/private-web/src/app/(account)/layout.tsx`
- `apps/private-web/src/app/(account)/plantillas/page.tsx`
- `apps/private-web/src/features/demo/demo-panel.tsx`
- `apps/private-web/src/features/equipment/workspace.tsx`
- `apps/private-web/src/features/ice24/ice24.css`
- `apps/private-web/src/features/jobs/jobs.css`
- `apps/private-web/src/features/navigation/destinations.ts`
- `apps/private-web/src/features/navigation/help-tips.ts`
- `apps/private-web/src/features/navigation/navigation-help.tsx`
- `apps/private-web/src/features/navigation/navigation.css`
- `apps/private-web/src/features/navigation/navigation.test.tsx`
- `apps/private-web/src/features/navigation/private-shell.tsx`
- `apps/private-web/src/features/templates/detail-screen.tsx`
- `apps/private-web/src/features/templates/field-screen.tsx`
- `tests/e2e/accessibility/keyboard.spec.ts`
- `tests/e2e/accessibility/screen-reader-preflight.spec.ts`
- `tests/e2e/accessibility/uxd-base-common.spec.ts`
- `tests/e2e/accessibility/uxd-machines.spec.ts`
- `tests/e2e/accessibility/uxd-navigation.spec.ts`
- `tests/e2e/accessibility/uxd-visual-adjustments.spec.ts`
- `tests/e2e/maintenance/reliable-maintenance.spec.ts`
- `tests/e2e/maintenance/scheduling.spec.ts`
- `tests/integration/components-ui.test.ts`
- `tests/integration/ui-services.test.ts`
- `tests/visual/review-page.ts`
- `tests/visual/screens.visual.ts`
- `tests/visual/ux-review.routes.ts`

## Capturas por pantalla y ancho solicitado en píxeles

El [inventario completo](capturas.txt) incluye los 1901 PNG que cambiaron frente a `88db9923`. Los nombres siguen los identificadores de las pruebas. Los anchos corresponden a la ventana de prueba. Las capturas de página completa conservan el ancho original de la imagen si el contenido ya excedía el de la ventana.

| Pantalla                              | 360 | 375 | 768 | 1280 | 1440 | 1600 | 1920 | Total |
| ------------------------------------- | --: | --: | --: | ---: | ---: | ---: | ---: | ----: |
| `administracion-ice24`                |   — |  12 |   5 |   10 |   10 |    — |    — |    37 |
| `archivos`                            |   — |  10 |   8 |   10 |   10 |    — |    — |    38 |
| `auditoria`                           |   — |   9 |   5 |    7 |    7 |    — |    — |    28 |
| `auditoria-detalle`                   |   — |   8 |   5 |    6 |    6 |    — |    — |    25 |
| `aviso-detalle`                       |   — |   5 |   3 |    3 |    3 |    — |    — |    14 |
| `aviso-no-disponible`                 |   — |   1 |   1 |    1 |    1 |    — |    — |     4 |
| `avisos`                              |   — |   5 |   3 |    3 |    3 |    — |    — |    14 |
| `avisos-filtro`                       |   — |   1 |   1 |    1 |    1 |    — |    — |     4 |
| `avisos-panel`                        |   — |   1 |   1 |    1 |    1 |    — |    — |     4 |
| `ayuda-navegacion`                    |   — |   2 |   2 |    2 |    2 |    — |    — |     8 |
| `base-comun-bloques`                  |   — |   2 |   2 |    2 |    2 |    — |    — |     8 |
| `base-comun-detalle`                  |   — |   9 |   9 |    9 |    9 |    — |    — |    36 |
| `base-comun-documentacion`            |   — |   1 |   1 |    1 |    1 |    — |    — |     4 |
| `base-comun-lista`                    |   — |   9 |   7 |    7 |    7 |    — |    — |    30 |
| `base-comun-retorno`                  |   — |   1 |   1 |    1 |    1 |    — |    — |     4 |
| `cambios-sin-guardar`                 |   — |   1 |   1 |    1 |    1 |    — |    — |     4 |
| `catalogo-componentes`                |   — |   1 |   1 |    3 |    3 |    — |    — |     8 |
| `configuracion-cuenta`                |   — |   3 |   2 |    3 |    3 |    — |    — |    11 |
| `configuracion-cuenta-componentes`    |   — |   6 |   6 |    6 |    6 |    — |    — |    24 |
| `configuracion-cuenta-datos`          |   — |   7 |   7 |    7 |    7 |    — |    — |    28 |
| `configuracion-cuenta-modelo`         |   — |   3 |   3 |    3 |    3 |    — |    — |    12 |
| `configuracion-cuenta-transferencias` |   — |   7 |   7 |    7 |    7 |    — |    — |    28 |
| `configuracion-cuenta-usuarios`       |   — |   7 |   7 |    7 |    7 |    — |    — |    28 |
| `ejemplos-interfaz`                   |   — |   1 |   1 |    1 |    1 |    — |    — |     4 |
| `enlace-otra-cuenta`                  |   — |   1 |   1 |    1 |    1 |    — |    — |     4 |
| `enlace-sin-permiso`                  |   — |   1 |   1 |    1 |    1 |    — |    — |     4 |
| `ice24-cuenta-detalle`                |   — |   6 |   4 |    4 |    4 |    — |    — |    18 |
| `ice24-cuentas`                       |   — |   2 |   2 |    2 |    2 |    — |    — |     8 |
| `ice24-modelo-detalle`                |   — |   1 |   1 |    1 |    1 |    — |    — |     4 |
| `ice24-panel`                         |   — |   1 |   1 |    1 |    1 |    — |    — |     4 |
| `ice24-plantilla-detalle`             |   — |   2 |   2 |    2 |    2 |    — |    — |     8 |
| `ice24-validacion-detalle`            |   — |   1 |   1 |    1 |    1 |    — |    — |     4 |
| `ice24-validaciones`                  |   — |   1 |   1 |    1 |    1 |    — |    — |     4 |
| `machine-from-maintenance`            |   — |   4 |   4 |    4 |    4 |    — |    — |    16 |
| `machine-record`                      |   — |   7 |   7 |    7 |    7 |    — |    — |    28 |
| `machine-record-calendar`             |   — |   9 |   9 |    9 |    9 |    — |    — |    36 |
| `machine-record-components`           |   — |   9 |   9 |    9 |    9 |    — |    — |    36 |
| `machine-record-frequencies`          |   — |   9 |   9 |    9 |    9 |    — |    — |    36 |
| `machine-record-history`              |   — |   6 |   6 |    6 |    6 |    — |    — |    24 |
| `maintenance-overdue`                 |   — |   1 |   1 |    1 |    1 |    — |    — |     4 |
| `maquinas`                            |   — |  12 |  12 |   12 |   12 |    — |    — |    48 |
| `offline-work-editor`                 |   — |   — |   1 |    1 |    1 |    — |    — |     3 |
| `perfil`                              |   — |  10 |  10 |   10 |   10 |    — |    — |    40 |
| `plantilla-asistente`                 |   — |   8 |   6 |    6 |    6 |    — |    — |    26 |
| `plantilla-campo`                     |   — |   8 |   8 |    8 |    8 |    — |    — |    32 |
| `plantilla-detalle`                   |   — |   8 |   6 |    6 |    6 |    — |    — |    26 |
| `plantilla-lista`                     |   — |   7 |   5 |    5 |    5 |    — |    — |    22 |
| `plantilla-panel`                     |   — |   8 |   6 |    6 |    6 |    — |    — |    26 |
| `resumen`                             |   — |  17 |  15 |   15 |   15 |    — |    — |    62 |
| `route-download-preview`              |   — |   1 |   1 |    1 |    1 |    — |    — |     4 |
| `selector-contexto`                   |   — |   8 |   7 |    7 |    7 |    — |    — |    29 |
| `shell`                               |   — |   8 |   7 |    7 |    7 |    — |    — |    29 |
| `sucursales`                          |   — |   9 |   7 |    7 |    7 |    — |    — |    30 |
| `sucursales-alta`                     |   — |   6 |   4 |    4 |    4 |    — |    — |    18 |
| `sucursales-bloques`                  |   — |   2 |   2 |    2 |    2 |    — |    — |     8 |
| `sucursales-detalle`                  |   — |   9 |   7 |    7 |    7 |    — |    — |    30 |
| `suscripcion`                         |   — |  10 |   6 |    9 |    9 |    — |    — |    34 |
| `ticket-order-origin`                 |   — |   1 |   1 |    1 |    1 |    — |    — |     4 |
| `tickets-list`                        |   — |  13 |  10 |   11 |   11 |    — |    — |    45 |
| `trabajo-detalle`                     |   — |   6 |   4 |    4 |    4 |    — |    — |    18 |
| `trabajos`                            |   — |  10 |   4 |    8 |    8 |    — |    — |    30 |
| `ui-mnt-01`                           |   — |  11 |   8 |    9 |    9 |    — |    — |    37 |
| `ui-mnt-02`                           |   — |   8 |   5 |    6 |    6 |    — |    — |    25 |
| `ui-sync-01`                          |   — |  10 |   8 |    9 |    9 |    — |    — |    36 |
| `ui-tkt-01`                           |   — |  14 |  11 |   12 |   12 |    — |    — |    49 |
| `ui-tkt-02`                           |   — |  13 |  10 |   11 |   11 |    — |    — |    45 |
| `ui-wo-01`                            |   — |  13 |  10 |   11 |   11 |    — |    — |    45 |
| `ui-wo-02`                            |   — |  11 |   9 |    9 |    9 |    — |    — |    38 |
| `ui-wo-03`                            |   — |  11 |   9 |    9 |    9 |    — |    — |    38 |
| `ui-wo-04`                            |   — |  11 |   9 |    9 |    9 |    — |    — |    38 |
| `usuarios-ficha`                      |   — |  10 |   8 |    8 |    8 |    — |    — |    34 |
| `usuarios-ficha-dueno`                |   — |   1 |   1 |    1 |    1 |    — |    — |     4 |
| `usuarios-ficha-suspendido`           |   — |   2 |   2 |    2 |    2 |    — |    — |     8 |
| `usuarios-invitar`                    |   — |   8 |   6 |    6 |    6 |    — |    — |    26 |
| `uxd14-administracion-ice24`          |   1 |   — |   1 |    1 |    — |    1 |    1 |     5 |
| `uxd14-archivos`                      |   1 |   — |   1 |    1 |    — |    1 |    1 |     5 |
| `uxd14-auditoria`                     |   1 |   — |   1 |    1 |    — |    1 |    1 |     5 |
| `uxd14-auditoria-denied`              |   1 |   — |   — |    1 |    — |    1 |    1 |     4 |
| `uxd14-avisos`                        |   1 |   — |   1 |    1 |    — |    1 |    1 |     5 |
| `uxd14-configuracion-cuenta`          |   1 |   — |   1 |    1 |    — |    1 |    1 |     5 |
| `uxd14-enlace-otra-cuenta`            |   1 |   — |   1 |    1 |    — |    1 |    1 |     5 |
| `uxd14-enlace-sin-permiso`            |   1 |   — |   1 |    1 |    — |    1 |    1 |     5 |
| `uxd14-execution-error`               |   1 |   — |   1 |    1 |    — |    1 |    1 |     5 |
| `uxd14-execution-unavailable`         |   1 |   — |   1 |    1 |    — |    1 |    1 |     5 |
| `uxd14-machine-record`                |   1 |   — |   1 |    1 |    — |    1 |    1 |     5 |
| `uxd14-maintenance`                   |   1 |   — |   1 |    1 |    — |    1 |    1 |     5 |
| `uxd14-maquinas`                      |   1 |   — |   1 |    1 |    — |    1 |    1 |     5 |
| `uxd14-menu`                          |   1 |   — |   1 |    1 |    — |    1 |    1 |     5 |
| `uxd14-perfil`                        |   1 |   — |   1 |    1 |    — |    1 |    1 |     5 |
| `uxd14-resumen`                       |   1 |   — |   1 |    1 |    — |    1 |    1 |     5 |
| `uxd14-resumen-operation-empty`       |   1 |   — |   1 |    1 |    — |    1 |    1 |     5 |
| `uxd14-resumen-operation-single`      |   1 |   — |   1 |    1 |    — |    1 |    1 |     5 |
| `uxd14-resumen-operation-small`       |   1 |   — |   1 |    1 |    — |    1 |    1 |     5 |
| `uxd14-sucursales`                    |   1 |   — |   1 |    1 |    — |    1 |    1 |     5 |
| `uxd14-sucursales-detalle`            |   1 |   — |   1 |    1 |    — |    1 |    1 |     5 |
| `uxd14-suscripcion`                   |   1 |   — |   1 |    1 |    — |    1 |    1 |     5 |
| `uxd14-trabajos`                      |   1 |   — |   1 |    1 |    — |    1 |    1 |     5 |
| `uxd14-trabajos-denied`               |   1 |   — |   — |    1 |    — |    1 |    1 |     4 |
| `uxd20-ficha`                         |   1 |   — |   — |    — |    — |    — |    1 |     2 |
| `uxd20-maquinas-bloques`              |   1 |   — |   — |    — |    — |    — |    1 |     2 |
| `uxd20-maquinas-lista`                |   1 |   — |   — |    — |    — |    — |    1 |     2 |
| `uxd23-orden`                         |   1 |   — |   — |    — |    — |    — |    1 |     2 |
| `uxd23-reporte`                       |   1 |   — |   — |    — |    — |    — |    1 |     2 |
| `uxd23-tablero`                       |   1 |   — |   — |    — |    — |    — |    1 |     2 |
| `uxd23-ticket`                        |   1 |   — |   — |    — |    — |    — |    1 |     2 |
| `uxd25-guided-execution`              |   — |   1 |   1 |    1 |    1 |    — |    — |     4 |
| `work-order-assign`                   |   — |  12 |   9 |   10 |   10 |    — |    — |    41 |
| `work-order-detail`                   |   — |  12 |   9 |   10 |   10 |    — |    — |    41 |
| `work-order-no-source`                |   — |  12 |   9 |   10 |   10 |    — |    — |    41 |
| `work-orders-filtered`                |   — |   1 |   1 |    1 |    1 |    — |    — |     4 |
| `work-orders-followup-board`          |   — |   1 |   1 |    1 |    1 |    — |    — |     4 |
| `work-orders-followup-list`           |   — |   1 |   1 |    1 |    1 |    — |    — |     4 |
| **Total**                             |  31 | 497 | 426 |  458 |  434 |   24 |   31 |  1901 |
