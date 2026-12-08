# UXD-23 — Correcciones de revisión de d0939166

## Alcance autorizado

Misma rama `codex/uxd-23-detalles-mantenimiento-tablero`, commit nuevo sobre `d093916678781c1ff7cc7b31c0a4554aeae842fb`. Publicar la rama y abrir PR a `main` sólo después de aprobar los controles solicitados; sin fusión ni despliegue.

- Tablero: presenta la página completa cargada (contrato máximo 100), sin «Cargar más». Lista mantiene su cantidad desplegada; alternar vistas no la aumenta. Cursor y «Siguiente página» conservados.
- Orden inicial por grupo: críticas primero, después fecha límite y folio para desempatar. El resto de prioridades no desplaza a una orden con fecha anterior. Una columna elegida por el usuario prevalece; sin elección no se anuncia `aria-sort` ni se materializa `orden=due` al regresar o filtrar.
- Fecha límite en tarjetas y tabla: zona rotulada «(Ciudad de México)», conservando el cálculo con `America/Mexico_City`.
- Retorno: «Volver a la orden» y «Volver al ticket». `ReturnLink` conserva destinos, parámetros, foco y posición; únicamente contrae «a el» cuando el nombre suministrado comienza con «el ».

No cambia contratos, consultas, permisos, transiciones, reservas ni datos históricos. No se añadieron dependencias ni fixtures de producción. El inventario de consumidores compartidos permanece en el README; las variantes existentes de `ReturnLink` conservan su texto. Se añadieron regresiones para el ticket, la orden y ambas colecciones.

## Regresiones

- Página con 25 y 94 pendientes más seis órdenes de otros estados: todas las columnas presentes, anuladas separadas, hasta 100 cargadas, límite independiente de Lista y siguiente página con contexto intacto.
- Crítica con fecha de diciembre de 2027 frente a órdenes de noviembre de 2026: prioridad inicial tanto por actividad como por ticket; elección explícita de fecha respetada; indicador de columna coherente.
- URL de retorno y cambio de filtro conservan el orden inicial sin transformarlo en una elección explícita.
- Navegador a 375 y 1280 px: demo ficticio existente con 24 pendientes y 48 órdenes de otros estados; regreso desde cierre conforme con foco/posición/filtros y cambio a Lista de 20. Se conservan los recorridos anidados y las aserciones de los dos ejes del tablero.

## Controles

La primera regresión focalizada detectó una expectativa antigua de `orden=due` en el enlace de paginación; se actualizó para exigir la ausencia de un orden no elegido. La repetición aprobó 86/86 pruebas en cinco archivos.

| Control                                             | Resultado                                                                                                                                                                                               |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Regresiones focalizadas                             | 86/86 en 5 archivos; [log](logs/revision-unit-verified.log)                                                                                                                                             |
| `pnpm check`                                        | Aprobado completo en checkout aislado: 213 archivos y 1,698 pruebas; formato, lint, tipos y seis controles del proyecto; [log](logs/revision-check.log)                                                 |
| `pnpm build`                                        | Aprobado: 14 tareas; [log](logs/revision-build.log)                                                                                                                                                     |
| Primera comparación oficial                         | 135 casos: 88 aprobados y 47 diferencias de imagen esperadas; 0 intermitentes/omitidos, 157.746 s. Accesibilidad: 61/61. Este intento no se presenta como aprobado; [log](logs/revision-ui-compare.log) |
| UI funcional de mantenimiento                       | 135/135, 0 fallos/intermitentes/omitidos, 201.392 s; [log](logs/revision-maintenance.log) y [reporte](../../../tmp/uxd23-review/maintenance-report/index.html)                                          |
| Actualización oficial de capturas                   | 74/74, 0 fallos/intermitentes/omitidos, 45.460 s; [log](logs/revision-ui-update.log)                                                                                                                    |
| Regeneración explícita del texto de retorno         | 4/4, 0 fallos/intermitentes/omitidos, 10.925 s; [log](logs/revision-return-update.log)                                                                                                                  |
| Comparación visual, accesibilidad y teclado finales | 238/238, 0 fallos/intermitentes/omitidos, 176.691 s, sin actualizar baselines; [log](logs/revision-ui-verified.log) y [reporte](../../../tmp/uxd23-review/verified-report/index.html)                   |

La verificación final comprende 154 pruebas de accesibilidad/teclado, 76 visuales y 8 capturas de mantenimiento. Sumadas a los 135 recorridos funcionales, son 373 casos de UI distintos aprobados sobre la fuente final. Storybook se compiló correctamente en las ejecuciones oficiales de UI. La integración de dominio no se repite en esta corrección de presentación: el cierre inicial conserva sus 63 pruebas aprobadas y no hay cambios de contratos ni comandos de negocio.

## Evidencia y límites

Comparaciones y actualización limitadas a las pantallas afectadas, en `mcr.microsoft.com/playwright:v1.62.1-noble`, Node 24.19.0, reloj `2026-10-20T16:00:00Z`, locale `es-MX` y zona `America/Mexico_City`. Se mantienen tolerancia `0.001`, accesibilidad y comprobaciones de foco/desplazamiento; no se añaden esperas arbitrarias.

Los logs y reportes completos son artefactos locales ignorados por Git. La evidencia automatizada no equivale a validación física. La aprobación humana UX de las baselines y CI remoto completo siguen siendo requisitos para integrar.

Las 47 diferencias iniciales se inspeccionaron en cuatro hojas de contacto y comparaciones anterior/actual/diferencia: texto de zona, indicador de columna sin orden elegido y reordenación dentro del grupo. El panel de descarga conserva sus datos y acciones; sus diferencias comienzan en la colección inferior. No se observaron recortes nuevos ni pérdida de controles. Se conserva el [informe de comparación](../../../tmp/uxd23-review/comparison-report/index.html), junto con las hojas y recortes en `tmp/uxd23-review/`.

Se actualizaron **51 baselines existentes, ninguna nueva**. Las cuatro del ticket desde orden se regeneraron explícitamente con `--update-snapshots all`: su diferencia de 402 píxeles por imagen quedaba bajo la tolerancia original. Se revisaron los cuatro encabezados y se confirmó que sólo cambia el texto del enlace; no cambian dimensiones ni otros controles. [Manifiesto de esta revisión](revision-baselines.json), con hashes anteriores y finales; [manifiesto acumulado de UXD-23](baselines.json), 436 archivos. La captura adicional de viewport de la primera entrega se conserva rotulada como histórica.

Comandos oficiales:

```powershell
pnpm test:ui -- --project=maintenance --grep-invert 'capturas a' --workers=6
pnpm test:ui:update -- --project=visual --project=maintenance --grep 'UI-WO-01|Órdenes filtradas|UXD-23 · Avance|Ticket desde orden|Descargar mi ruta|UXD-23 · capturas.*tablero' --workers=6
pnpm test:ui -- --update-snapshots all --project=visual --grep 'Ticket desde orden' --workers=6
pnpm test:ui -- --grep 'UI-WO-01|Órdenes filtradas|UXD-23 · Avance|Ticket desde orden|Descargar mi ruta|Mantenimiento.*Órdenes|Matriz · Órdenes de trabajo|UXD-23 · capturas|keyboard.spec|uxd-tickets.spec|uxd-unified-filters.spec|uxd-polish.spec|screen-reader-preflight.spec' --workers=6
```

Los archivos ajenos `next-env.d.ts`, `public/sw.js`, `.impeccable`, plan y prompts permanecen excluidos. Las nueve rutas respaldadas se verifican por SHA-256 antes de sincronizar y después del commit.

## Ajustes menores tras el PR #110 — 2026-12-08

Rama `codex/uxd-23-ajustes-menores`, creada en un worktree nuevo desde `origin/main` (`13825a2fcb7551924e857f931e01e1ae5131c927`). La miga «Tickets» valida `desde` con `ticketReturnHref` y conserva filtros, orden, vista y contexto; sólo usa `volver` cuando falta `desde`. Órdenes, destinos externos, rutas inválidas y origen vacío vuelven a la lista sin filtros. Ocho regresiones nuevas; el enlace superior «Volver a …» conserva su comportamiento.

Se inspeccionaron antes y después y se regeneraron **únicamente** estas imágenes en el contenedor oficial, con `--update-snapshots all` y `--grep` limitado:

- `tests/visual/__screenshots__/ui-wo-01--tablero--escritorio.png`
- `tests/visual/__screenshots__/ui-wo-01--tablero--escritorio-amplio.png`
- `tests/visual/__screenshots__/ui-wo-01--tecnico--movil.png`

La de Técnico móvil también contenía `America/Mexico_City`. Las tres muestran ahora «(Ciudad de México)»: sólo cambia el texto de fecha, sin cambios de dimensiones ni nuevos recortes. Inventario completo por SHA-256: ninguna otra captura cambió. Se actualizaron sus tres hashes en [baselines.json](baselines.json); el manifiesto histórico `revision-baselines.json` se conserva.

| Control solicitado                                      | Resultado                                                                                                                 |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Unitarias de tickets                                    | 48/48 en 6 archivos, incluidos los 8 casos nuevos; [log](logs/minor-tickets-unit.log)                                     |
| `pnpm check`                                            | Aprobado: formato, lint, tipos, controles del proyecto y 1,706/1,706 pruebas en 213 archivos; [log](logs/minor-check.log) |
| Actualización oficial limitada                          | 3/3; [log](logs/minor-baselines-update.log)                                                                               |
| Comparación visual UI-WO-01, sin actualizar             | 52/52, a 375, 768, 1280 y 1440 px                                                                                         |
| `tests/e2e/accessibility/uxd-tickets.spec.ts`           | 22/22                                                                                                                     |
| `tests/e2e/maintenance/uxd-maintenance-details.spec.ts` | 19/19, incluido retorno con foco, posición y filtros, y capturas existentes a 360/1920 px                                 |

La ejecución final agrupó **93/93 casos**, 0 fallos/intermitentes/omitidos, en 65.211 s: [log](logs/minor-ui-verified.log) y [reporte local](../../../tmp/uxd23-minor/verified-report/index.html). Storybook se compiló correctamente en el contenedor. Se conservaron imagen oficial, Node, reloj, datos, tolerancia y reglas de accesibilidad. Dos intentos previos no llegaron a ejecutar pruebas: Docker estaba detenido y después la copia detectó archivos de compilación en cambio; se inició Docker y se repitió con el checkout estable.

Comandos de reproducción:

```powershell
pnpm exec vitest run apps/private-web/src/features/tickets apps/private-web/src/features/maintenance/tickets
pnpm check
pnpm test:ui -- --update-snapshots all --project=visual --grep 'Escritorio (1280|1440).*UI-WO-01.*Tablero con responsables y fechas variados|Móvil 375.*UI-WO-01.*Técnico$' --workers=6
pnpm test:ui -- tests/visual/screens.visual.ts tests/e2e/accessibility/uxd-tickets.spec.ts tests/e2e/maintenance/uxd-maintenance-details.spec.ts --grep 'UI-WO-01|uxd-tickets.spec|uxd-maintenance-details.spec' --workers=6
```

El checkout principal conserva rama, commit, estado y los SHA-256 de sus diez archivos locales ajenos. Los archivos excluidos permanecen fuera del commit. Logs y reportes son artefactos locales ignorados; la revisión automatizada y de imágenes no es una prueba física. CI remoto completo y aprobación humana UX quedan pendientes para integrar; este ajuste sólo publica el PR, sin fusión, despliegue ni trabajo de UXD-24.
