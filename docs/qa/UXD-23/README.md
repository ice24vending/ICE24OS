# UXD-23 — Detalles de Mantenimiento y tablero

La revisión posterior de `d0939166` se registra en [revision.md](revision.md), con sus correcciones, pruebas y capturas afectadas. Los resultados del primer cierre que siguen se conservan como evidencia histórica.

## Base y alcance

Rama: `codex/uxd-23-detalles-mantenimiento-tablero`.

Base verificada después de `git fetch origin main`: `15a8de2034584ea99c2841aa93814c6d4d4c360e`. Incluye UXD-20 (`144646b7`, PR #103), UXD-21 (`51b0a3ca`, PR #105) y UXD-22 partes 1/2 (`8c4d84ab`, PR #107; `15a8de20`, PR #108). El checkout inicial estaba en `92af43d4`; la rama nueva se creó directamente desde la referencia remota actualizada.

La validación final y los hooks de commit se ejecutan en el checkout aislado `C:/Users/isaac/.codex/worktrees/uxd-23/ICE24OS`, desde la misma base y con una copia local excluida del plan y del prompt. Esto evita que el formato pendiente de `.impeccable` en el checkout original afecte los controles de la implementación.

Se leyeron `apps/private-web/AGENTS.md`, `context/PROJECT_RULES.md`, el plan local `docs/backlog/uxd-revision-2026-12-03.md` (5, 5b, 5e, 6), `docs/qa/phase-6/ui-quality.md` y las guías de navegación/componentes cliente de la versión de Next instalada. Las decisiones finales del plan prevalecen. No se inició UXD-24/25/27/26.

No hay cambios de contratos, migraciones, API de negocio, permisos, reglas de transición, reservas, evidencia, revisión ni auditoría. No se abrió PR, no se fusionó y no se desplegó.

## Cambios visibles

- Reportar falla usa un selector de máquina con búsqueda y teclado, dentro del conjunto autorizado por cuenta/sucursal/máquina. Secciones Máquina, Falla y Fotos; ayuda de evidencia junto al control; formulario de lectura y resumen auxiliar en escritorio.
- Ticket y orden muestran su folio en el encabezado, datos y acciones adaptables, navegación de Mantenimiento y un único retorno contextual arriba. Las migas propias se ocultan en móvil siguiendo UXD-20. El ticket de origen es un enlace de acción reconocible.
- Tablas con enlace real, fila clicable y chevron; tarjetas con «Ver ticket»/«Ver orden». Retorno conserva filtros, vista, orden, página, cantidad desplegada, anuladas, contexto, foco y posición de lectura, incluidos los dos ejes del carril. Los orígenes externos, ajenos o inválidos vuelven a un destino interno seguro.
- Tablero por estado real: Pendientes de iniciar, En atención, Con seguimiento, Correcciones registradas, Cierre conforme; Anuladas aparte. Verde sólo para cierre conforme. Prioridad, vencimiento y no conformidad se expresan también con texto en tarjetas. Aviso y vencimiento usan `alertAt`/`dueAt` efectivos; no se introduce una ventana fija.
- Conteos de órdenes se refieren a registros cargados/mostrados en la página, con aviso explícito de páginas adicionales. El ordenamiento se aplica al conjunto cargado antes de «Cargar más». Un resultado corregido no se presenta como conforme sin evidencia.

El inventario previo de estados y transiciones está en [board-state-map.md](board-state-map.md). El detalle del formulario, autorización y selector está en [tickets-scope.md](tickets-scope.md).

## Decisiones técnicas y consumidores compartidos

Se reutilizan `MaintenanceMachineFilter`, `FilterPanel`, `Table`, `ButtonLink`, `PageHeader`, `DetailLayout`, las columnas adaptables de UXD-20 y `ReturnLink`. No se modifica `packages/ui`.

`maintenance/detail-navigation.ts` valida destinos de mantenimiento por ruta e identificador. `desde` conserva orígenes anidados; los enlaces antiguos con `volver`/`fromOrder` siguen funcionando. La navegación de ejecución se limita a preservar el recorrido: `routed-execution-screen.tsx` contiene las dependencias de Next para que `ExecutionScreen`, también usado en la aplicación offline independiente, no las incorpore a su bundle. No se añade ejecución guiada.

La memoria de retorno almacena como máximo diez posiciones y sólo coordenadas/identificadores/rutas. El foco se resuelve dentro del `main` visible y listo, evitando páginas anteriores retenidas por Next. El límite de espera de preparación existente se conserva.

Consumidores inventariados de `return-focus`/`page-focus` (rutas bajo `apps/private-web/src/features`):

| Área                  | Consumidores/variantes                                                                                                                                                                                                     |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Infraestructura       | `navigation/private-shell.tsx`, `navigation/page-focus.ts`: captura y restauración                                                                                                                                         |
| Máquinas y sucursales | `machines/{list-screen,detail-screen}.tsx`, `branches/{list-screen,detail-screen}.tsx`                                                                                                                                     |
| Mantenimiento         | `tickets/{list-screen,detail-screen}.tsx`, `maintenance/tickets-screen.tsx`, `work-orders/work-orders-screen.tsx`, `work-orders/routed-execution-screen.tsx`                                                               |
| Otros módulos         | `users/{users-table,member-screen}.tsx`, `notifications/{center,detail-screen}.tsx`, `templates/{list-screen,detail-screen}.tsx`, `jobs/{center,detail}.tsx`, `ice24/screen.tsx`, `summary/{summary-screen,attention}.tsx` |

Las regresiones incluyen tabla/tarjeta, detalle encadenado, cambios de URL, filtros y orden, fila ausente, enlace inválido, almacenamiento ausente/corrupto, contenedores desplazables, IDs duplicados en páginas ocultas y preparación de páginas. El selector de máquina conserva su comportamiento en Lista/Calendario; sólo añade una etiqueta opcional de limpieza para el nuevo consumidor.

## Validación ejecutada

Entorno: Windows, Node `24.19.0`, pnpm `11.24.0`; UI en `mcr.microsoft.com/playwright:v1.62.1-noble`, reloj `2026-10-20T16:00:00Z`, zona `America/Mexico_City`, datos ficticios del demo y tolerancia original `0.001`.

| Control                                                                       | Resultado                                                                                                                                                                        |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check`                                                                  | Aprobado completo en el checkout aislado: formato, lint, tipos, seis controles del proyecto y pruebas. [Log](check-isolated.log)                                                 |
| `pnpm lint`                                                                   | Aprobado dentro de `pnpm check`                                                                                                                                                  |
| `pnpm typecheck`                                                              | Aprobado, 23 tareas, dentro de `pnpm check`                                                                                                                                      |
| `pnpm typecheck:review`                                                       | Aprobado en la validación final. [Log](typecheck-review-final.log)                                                                                                               |
| Límites de módulos, infraestructura, identidad, colores, contraste y catálogo | Los seis controles aprobados por separado                                                                                                                                        |
| `pnpm test`                                                                   | 213 archivos y 1,688 pruebas aprobadas dentro de `pnpm check`                                                                                                                    |
| `pnpm build`                                                                  | 14 tareas aprobadas en el checkout aislado. [Log](build-isolated.log)                                                                                                            |
| `pnpm storybook:build`                                                        | Aprobado en el checkout aislado. [Log](storybook-isolated.log)                                                                                                                   |
| Integración tickets/órdenes/programación                                      | `ICE24_BROWSER_TESTS=1`: 3 archivos, 63 pruebas aprobadas, ninguna omitida. Incluye Chromium real, IndexedDB cifrado y PostgreSQL transaccional. [Log](integration-isolated.log) |
| UI global de cierre (4,746 casos)                                             | 4,746/4,746 aprobadas, 0 fallos, 0 intermitentes y 0 omitidas; 2,641.198 s (44.02 min), sin actualizar baselines. [Log](logs/ui-full-verified.log)                               |
| UI global de diagnóstico                                                      | 4,732 aprobados, 12 fallidos, 2 intermitentes y 0 omitidos; 45,7 min. Este intento no se marca aprobado. [Log](logs/ui-full-final.log)                                           |
| Comparación visual y accesibilidad finales                                    | 102/102 aprobadas, 0 intermitentes y 0 omitidas; sin actualizar baselines. [Log](logs/ui-tickets-list-verified.log)                                                              |
| Mantenimiento, preflight, tickets y filtros                                   | 196 aprobadas y 1 intermitente de 197; la espera incompleta del filtrado se corrigió y se repitió el archivo completo. [Log](logs/ui-maintenance-preflight-final.log)            |
| Sincronización, todas las variantes                                           | 77/77 aprobadas, 0 intermitentes y 0 omitidas; sin cambios de baselines. [Log](logs/ui-sync-final.log)                                                                           |
| Retorno y filtros de órdenes, última repetición                               | 13/13 aprobadas, 0 intermitentes y 0 omitidas; 24.910 s. [Log](logs/ui-reliable-confirmed.log)                                                                                   |

La suite global final incluye 141 pruebas de mantenimiento, 15 de modo sin conexión, 2,182 de accesibilidad y 2,408 visuales. El [informe HTML completo](../../../tmp/uxd23-visual-review/full-verified-report/index.html) está conservado localmente. Todos los controles locales de cierre están aprobados; los intentos anteriores de la tabla documentan el diagnóstico y las correcciones.

La prueba adicional de navegador detectó la inclusión accidental de navegación Next en el bundle offline; se separó el wrapper y se repitió satisfactoriamente. La primera corrida oficial de UI detectó desbordamiento del carril, separación insuficiente de migas y expectativas antiguas de enlaces. Se corrigieron sin reducir aserciones, cobertura, accesibilidad ni tolerancias.

El primer `pnpm check` en el checkout original se detuvo por el formato de dos archivos ajenos preexistentes de `.impeccable`; ese intento no se presenta como aprobado. El resultado completo anterior corresponde al checkout aislado. Los logs enlazados son artefactos locales ignorados por Git; este documento conserva los resultados para la revisión del commit.

Los recorridos de escritura del demo usan adaptadores de prueba expresamente rotulados; no presentan escrituras simuladas como persistencia real. La suite de integración comprueba los comandos reales, acceso cruzado, estados, reaperturas, no conformidad, versión, reservas e idempotencia.

Comando de integración final, ejecutado desde el checkout aislado después del build:

```powershell
$env:ICE24_BROWSER_TESTS = '1'
pnpm exec vitest run --config vitest.integration.config.ts tests/integration/tickets.test.ts tests/integration/work-orders.test.ts tests/integration/maintenance-periods.test.ts
```

## Evidencia visual y límites

Se cubren 360/375, 768, 1280/1440 y 1920 px; teclado, foco/posición, texto largo, zoom 200 %, controles internos de tarjetas y ausencia de desbordamiento. Las baselines se generaron únicamente con el contenedor oficial, después de inspeccionar los cambios intencionales: **428 modificadas y 8 nuevas**. El [registro de revisión](visual-review.md) documenta los hallazgos y las diferencias; el [manifiesto](baselines.json) identifica las 436 capturas con sus hashes. Se verificaron todos los enlaces y hashes de evidencia.

La automatización no equivale a prueba física en teléfono, guantes o lector de pantalla real. Tampoco acredita MFA en producción. La revisión UX humana de baselines y CI remoto completo siguen siendo requisitos antes de integrar; no se solicitó publicación de rama ni PR.

## Conservación de cambios ajenos

`next-env.d.ts`, `public/sw.js`, `.impeccable`, el plan y los prompts están excluidos de los commits de implementación. No se editó `.impeccable`, el plan ni los prompts. No se utilizó `reset`, `clean` ni `stash`.

El respaldo temporal inicial no persistió entre entornos de ejecución. Se recuperaron los bytes originales de los dos archivos regenerados desde el árbol de snapshot inicial `84047c500effa1a2df57035dd9a6ab628cfe2bc8`, creado el 07/12/2026 a las 20:30:37.977, antes del primer comando del chat. Se compararon las nueve rutas ajenas de ese snapshot: todas coinciden byte por byte. La copia estable y su manifiesto están en `tmp/uxd23-originals/` (ignorados por Git).

| Archivo restaurado               | SHA-256 original y final                                           |
| -------------------------------- | ------------------------------------------------------------------ |
| `apps/private-web/next-env.d.ts` | `0f70629890b72a0a82e91972cc032c04b658b26c265373cb711cf576bfbf8fcc` |
| `apps/private-web/public/sw.js`  | `ad716529c30f4eff02ed5e29b84904b6c4b62a5b483bb061aa84f37e20bd7600` |
