# UXD-23 · Revisión de capturas y recorridos

Revisión técnica local de Codex. No sustituye la aprobación humana UX del PR exigida por [ui-quality.md](../phase-6/ui-quality.md), ni constituye una prueba física de dispositivos. Este documento registra el cierre inicial `d0939166`; las correcciones posteriores y la autorización de PR se documentan en [revision.md](revision.md). No se integró esta rama.

## Entorno reproducible

- Contenedor oficial `mcr.microsoft.com/playwright:v1.62.1-noble`, Node `24.19.0`.
- Relojes de servidor y navegador: `2026-10-20T16:00:00Z`; idioma `es-MX`, zona `America/Mexico_City`.
- Datos demo ficticios y roles existentes. Las escrituras del recorrido E2E de reporte/asignación se interceptan explícitamente en el límite HTTP; los resultados no se presentan como validación de persistencia real.
- Capturas `fullPage`, fuentes cargadas, animaciones desactivadas y tolerancia original `maxDiffPixelRatio: 0.001`.
- Las barras fijas de demo/navegación aparecen a la altura del viewport inicial dentro de una captura larga. Las pruebas interactivas verifican que los controles pueden verse, enfocarse y accionarse al desplazar la página; la captura larga por sí sola no demuestra esto.

## Cobertura visual

La galería existente cubre 375, 768, 1280 y 1440 px. Se añaden ocho capturas a 360 y 1920 px de reporte, ticket, orden y tablero. El reporte tiene recorridos funcionales y de accesibilidad a 360, 375, 768, 1280, 1440 y 1920 px. El tablero conserva sus pruebas de geometría, teclado, foco y desplazamiento a 375, 390, 768, 1280, 1440 y 1920 px, más la captura y comprobación de ancho a 360 px.

La [captura histórica de viewport del tablero a 360 px](tablero--360-viewport.png), tomada para `d0939166` en el mismo contenedor y con los mismos datos y reloj, muestra el carril después de desplazar la página: encabezado y dos tarjetas completos entre las barras fijas. Geometría observada: `scrollX=0`, `scrollY=674`, carril `y=175`, altura `640`, ancho de documento dentro de `360`. No añade una baseline ni cambia tolerancias. El texto actualizado de las fechas se comprueba en la [baseline vigente a 360 px](../../../tests/visual/__screenshots__/uxd23-tablero--360.png).

| Composición               | Diferencia intencional inspeccionada                                                                                                | Evidencia final                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reportar falla            | Selector único buscable; secciones Máquina, Falla y Fotos; ayuda junto a evidencias; resumen auxiliar de escritorio                 | [360](../../../tests/visual/__screenshots__/uxd23-reporte--360.png), [1920](../../../tests/visual/__screenshots__/uxd23-reporte--1920.png)                                                                                                                                                                                                                                              |
| Detalle del ticket        | Folio en encabezado, regreso contextual y fichas adaptables                                                                         | [360](../../../tests/visual/__screenshots__/uxd23-ticket--360.png), [1920](../../../tests/visual/__screenshots__/uxd23-ticket--1920.png)                                                                                                                                                                                                                                                |
| Detalle de la orden       | Folio, enlace reconocible al ticket, información y acciones separadas; una vuelta superior                                          | [360](../../../tests/visual/__screenshots__/uxd23-orden--360.png), [1920](../../../tests/visual/__screenshots__/uxd23-orden--1920.png)                                                                                                                                                                                                                                                  |
| Tablero                   | Avance real, incidencias en las tarjetas, correcciones separadas de cierre conforme, anuladas aparte y alcance explícito de conteos | [360](../../../tests/visual/__screenshots__/uxd23-tablero--360.png), [1920](../../../tests/visual/__screenshots__/uxd23-tablero--1920.png)                                                                                                                                                                                                                                              |
| Confirmación de ruta      | Panel de descarga conservado; colección inferior organizada por avance real                                                         | [375](../../../tests/visual/__screenshots__/route-download-preview--tecnico--movil.png), [768](../../../tests/visual/__screenshots__/route-download-preview--tecnico--tableta.png), [1280](../../../tests/visual/__screenshots__/route-download-preview--tecnico--escritorio.png), [1440](../../../tests/visual/__screenshots__/route-download-preview--tecnico--escritorio-amplio.png) |
| Ejecución/cierre/revisión | Navegación de módulo y regreso superior contextual; el formulario y sus reglas mantienen el alcance anterior                        | Galería `ui-wo-02`, `ui-wo-03`, `ui-wo-04` en los cuatro tamaños existentes                                                                                                                                                                                                                                                                                                             |
| Storybook                 | Matrices existentes de Tickets y Órdenes de trabajo                                                                                 | Galería `matriz-mantenimiento-tickets` y `matriz-mantenimiento-órdenes-de-trabajo`                                                                                                                                                                                                                                                                                                      |

Ejecución y cierre tiene cinco historias existentes (`Ejecucion`, `FaltantesDeCierre`, `SoloLectura`, `Revision`, `RevisionSoloConsulta`) y no tiene matriz. El build y la suite completa `accessibility/stories.spec.ts` cubren estos consumidores; no se añadió una matriz ni se amplió UXD-25.

## Inventario de baselines

Las actualizaciones oficiales produjeron **428 PNG modificados y 8 nuevos: 436 en total**. El [manifiesto individual](baselines.json) incluye ruta, tipo de cambio y SHA-256 de cada archivo. Los ocho PNG nuevos coinciden byte por byte con las capturas inspeccionadas previamente (incluida la recaptura del diagnóstico a 1920 px). Las matrices de Órdenes de trabajo se ejecutaron y no requirieron cambios de imagen.

| Familia de captura                            | PNG modificados o nuevos |
| --------------------------------------------- | -----------------------: |
| Matriz de Tickets                             |                        4 |
| Ticket desde orden                            |                        4 |
| Lista de tickets                              |                       32 |
| Confirmación de descarga de ruta              |                        4 |
| Reportar falla (`ui-tkt-01`)                  |                       56 |
| Detalle del ticket (`ui-tkt-02`)              |                       52 |
| Órdenes (`ui-wo-01`)                          |                       32 |
| Ejecutar, cerrar y revisar (`ui-wo-02/03/04`) |                       96 |
| Asignar técnico desde ticket                  |                       44 |
| Detalle de orden                              |                       44 |
| Asignar técnico sin origen                    |                       48 |
| Órdenes filtradas                             |                        4 |
| Seguimiento en tablero y lista                |                        8 |
| Capturas nuevas de 360/1920                   |                        8 |

Comparación preliminar: 583 casos, 162 aprobados y 421 fallidos (400 diferencias visuales intencionales, 8 capturas nuevas, 8 pasos de selección de galería y 5 casos funcionales que se corrigieron); sin omitidos ni intermitentes. Revalidación de ajustes: 19 casos, 8 funcionales aprobados y 11 diferencias de imagen esperadas; sin omitidos ni intermitentes. Actualización oficial: 582 aprobados, 1 intermitente, 0 fallidos y 0 omitidos, en 7,0 minutos. El resultado definitivo de toda la suite se informa por separado en el README.

Comparación final de lista de tickets, matriz y confirmación de ruta: 60 casos, 40 aprobados y 20 diferencias de imagen revisadas, sin intermitentes ni omitidos, en 64,542 s. La actualización posterior aprobó 60/60 en 36,667 s. La comprobación **sin actualizar** aprobó 102/102 (60 visuales y 42 de accesibilidad) en 62,466 s, sin intermitentes ni omitidos. El centro de sincronización se revalidó contra sus baselines existentes: 77/77 (44 visuales y 33 de accesibilidad) en 61,563 s, sin intermitentes ni omitidos.

La **suite global final**, ejecutada con `pnpm test:ui -- --workers=6`, aprobó **4.746/4.746**, con **0 fallos, 0 intermitentes y 0 omitidos**, en **2.641,198 s (44,02 min)**. Incluye mantenimiento (141), modo sin conexión (15), accesibilidad (2.182) y visual (2.408). No se modificaron fuentes, datos ni baselines durante esa corrida. El [log completo](logs/ui-full-verified.log) es un artefacto local ignorado por Git; el informe HTML está conservado en `tmp/uxd23-visual-review/full-verified-report/`. Los intentos previos permanecen como evidencia de diagnóstico y no se presentan como aprobados.

Antes del control global, la revalidación de mantenimiento y preflight tuvo 196 aprobados y 1 intermitente entre 197 casos, sin fallos ni omitidos (291,507 s). La primera ampliación de su helper de espera aplicó el título de la lista al detalle: 7 aprobados y 6 fallos de expectativa entre 13 casos (63,729 s). Se hicieron explícitos los títulos distintos, conservando las dos señales de disponibilidad y todas las comprobaciones de foco/desplazamiento. El archivo completo aprobó después 13/13, sin intermitentes ni omitidos (24,910 s), y volvió a pasar dentro de la suite global final.

## Hallazgos corregidos durante la revisión

- El texto oculto de los enlaces de tarjetas escapaba del contenedor horizontal del tablero. Se estableció el contenedor de posicionamiento; se conservaron las aserciones de ajuste de documento, teclado, foco y desplazamiento.
- La miga de shell y el retorno nuevo estaban demasiado próximos. Reporte, órdenes y ejecución usan ahora migas propias con la separación existente de UXD-20 y ocultan la miga móvil cuando hay retorno.
- El retorno a tabla podía restaurar el foco fuera de la parte visible al no recuperar el desplazamiento horizontal. Se añadieron restauración de su contenedor y comprobación horizontal del elemento enfocado.
- A 1920 px las cinco columnas caben completas. La prueba exige el desplazamiento horizontal sólo donde existe, conservando comprobaciones de geometría, foco, recorrido completo, tamaño de objetivos y desbordamiento de documento.
- Un selector E2E antiguo «Órdenes» era ambiguo por la nueva miga de escritorio. Ahora acciona el único «Volver a órdenes» y conserva la comprobación de cambios sin guardar y bloqueo sin conexión.
- El paso de galería que busca Máquina declara ahora el rol `combobox` y nombre exacto, para no coincidir con el selector global de contexto. Sus dos consumidores (captura normal y captura de carga en `tests/visual/review-page.ts`) esperan el formulario visible e hidratado antes de interactuar.
- Durante la actualización apareció un fallo intermitente de `document-title` a 768 px tras cambiar la presentación de Anuladas; el segundo intento pasó. La prueba ahora espera la URL de la operación, el main visible e hidratado y el título exacto antes de ejecutar axe una sola vez. No se desactivó ni se relajó la regla. Este intento se registra separado del resultado de la suite final.
- La revalidación funcional detectó otra medición prematura del título al limpiar filtros. Su helper esperaba hidratación, pero no la transición en curso. Ahora exige también `data-page-ready="true"`, que la aplicación sólo publica cuando termina de filtrar, y el título exacto. Se conserva el intento intermitente en el informe y se revalida el archivo completo.
- La suite completa detectó un píxel extra de desplazamiento en la lista de tickets a 1440 px. Los folios ocultos quedaban fuera del extremo derecho y la columna del enlace no reservaba todo su padding. El ajuste local conserva un objetivo de 44 × 44 px, 8 px de margen y el contorno completo de foco (2 px más 4 px de separación). La regresión comprueba tanto el ancho real del contenedor como ese foco, sin tolerancia adicional.
- La confirmación de «Descargar mi ruta» conserva íntegro su panel de descarga. Sus cuatro diferencias de imagen comienzan en la colección de órdenes inferior: grupos de avance, conteos, enlaces y fechas con zona. Se inspeccionaron antes de actualizar la familia `route-download-preview`.
- Dos capturas del centro de sincronización a 768 px fueron intermitentes: una petición de salud iniciada antes de cortar la red autorizaba un intento de subida que terminaba como error real en la cola. La traza confirma salud HTTP 200 seguida de `POST /api/files/upload-sessions` sin red. Se adelantó el mismo fixture de servicio no disponible al inicio del escenario, antes de preparar la cola; las baselines de sincronización se conservan.

## Recorridos automatizados

`tests/e2e/maintenance/uxd-maintenance-details.spec.ts` cubre reporte con foto → ticket → asignación → orden → operación permitida → ticket → lista; retorno anidado a lista y tablero con filtros, orden, límite de carga, anuladas, foco y posición; enlaces directos/orígenes inválidos; rol de consulta; reapertura histórica y revisión no conforme; vuelta desde ejecución a orden y tablero; selector por teclado y texto largo con `CSS zoom: 2` (comprobación de reflow, no zoom físico).

Resultados exactos y comandos de cierre: véase [README](README.md). Las comparaciones preliminares se conservan como registros de diagnóstico y no se contabilizan como checks aprobados.
