# UXD-25 — Ejecución en campo

Estado al 9 de diciembre de 2026: implementación y verificación local terminadas.
El trabajo y las corridas iniciales comenzaron el 8 de diciembre. Este documento distingue
pruebas ejecutadas, adaptadores de prueba y validación pendiente; no acredita CI ni validación física.

## Rama y base

- Rama: `codex/uxd-25-ejecucion-campo`.
- Base comprobada mediante `git fetch origin main`: `06b81a97` (UXD-24, PR #112).
- Dependencias integradas: UXD-20 `144646b7`; UXD-21 `51b0a3ca`; UXD-22 `8c4d84ab`
  y `15a8de20`; UXD-23 `13825a2f` y ajuste `ac5cbb87`; UXD-24 `06b81a97`.
- No se abre PR, no se fusiona y no se despliega en esta entrega.

## Alcance y compatibilidad

Se retiró intencionalmente `<MaintenanceNavigation current="orders" />` de la pantalla
de ejecución: las pestañas Calendario, Lista, Tickets y Órdenes ocupaban espacio vertical
en móvil y dificultaban mantener visibles el progreso y las acciones de campo. Permanecen
«Volver a la orden», los breadcrumbs y el progreso navegable de los cuatro apartados.
La decisión queda sujeta a la aprobación UX de las baselines. Este ajuste documental
de revisión no cambia la interfaz ni requiere regenerar capturas.

La ejecución se compone de diagnóstico, actividades realizadas, pruebas y recomendación.
Las opciones pertenecen a la definición versionada del trabajo. La definición congelada
en la orden y en el paquete descargado es la fuente para interpretar y validar respuestas.
Las opciones nuevas empiezan sin selección. «Otro» exige explicación; una anomalía exige
explicación, resultado y seguimiento compatibles. Las lecturas, unidades, fotos, lotes y
firmas conservan sus contratos de cierre. Las piezas previstas nunca se copian como consumo.

Las definiciones anteriores y las revisiones que sólo contienen texto conservan ese texto;
no se deducen selecciones. Los paquetes `formatVersion: 1`, borradores, cola y resoluciones
anteriores continúan admitidos. Las selecciones guiadas y su texto se resuelven juntos por
apartado en un conflicto. Los registros conservan versión esperada, idempotencia, permisos
y auditoría.

## Inventario de datos

- `packages/contracts/src/equipment.ts`: definición de actividad y publicación de plantillas.
- `packages/contracts/src/private/maintenance/work-orders.ts`: definición congelada en orden.
- `packages/contracts/src/private/maintenance/evidence.ts`: ejecución y revisiones.
- `packages/contracts/src/private/maintenance/offline.ts`: paquete, operación y sincronización.
- `packages/contracts/src/private/maintenance/conflicts.ts`: comparación y resolución.
- `packages/domain`: validación común de ejecución, incluida completitud y pertenencia a guía.
- `apps/api/src/modules/work-orders/infrastructure`: revisiones append-only en
  `maintenance.work_order_executions.execution`; orden con definición y versión propias.

La persistencia JSONB versionada existente puede conservar los datos adicionales; no se
reescribe una definición histórica ni se necesita migrar las respuestas de texto anteriores.

Las opciones oficiales se escriben en `equipment.template_versions.definition`: el borrador
se puede editar y la publicación congela su versión. Las actividades propias usan
`catalog_entries.data.maintenanceActivity` con `row_version` y `schemaVersion: 1`.
El worker copia la definición a la actividad programada; la orden conserva su snapshot
y `templateVersion`. Cada ejecución se añade como revisión, sin sobrescribir la anterior.

`TemplateEditor` se consume desde `equipment/workspace` e `ice24/screen`;
`MachineComponentsPanel` ofrece autoría de componentes propios en la ficha de máquina.
La lectura de respuestas se comparte con comparación/revisión y el centro de sincronización.
Los paquetes antiguos se mantienen compatibles. Para descargar definiciones nuevas con guía
se debe actualizar primero la aplicación: un cliente antiguo con contratos estrictos no
interpreta los campos nuevos. El despliegue requiere coordinar esa actualización, como
describe la documentación API.

## Cobertura automatizada

| Capa                               | Cobertura                                                                                                                                                                                             |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Playwright online guiado           | Seis anchos, ninguna respuesta premarcada, Otro, anomalía, texto largo, payload íntegro al guardar, foco tras guardado, cero piezas consumidas implícitamente y evidencia de lectura/firma/lote/fotos |
| Playwright histórico               | Captura de evidencia, cierre bloqueado, requisitos enlazados, reapertura, corrección y versiones conservadas                                                                                          |
| Playwright offline guiado          | Descargar, capturar, guardar, recargar sin red, reconectar, sincronizar; respuesta perdida/reintento; conflicto y resolución por rol autorizado                                                       |
| Integración navegador + PostgreSQL | Chromium/IndexedDB cifrado con comandos transaccionales reales; conflicto, resolución repetida idempotente y un único cierre, actividad completada, auditoría y orden                                 |
| Accesibilidad                      | Axe WCAG 2.2 AA sin reducir reglas/tolerancias, teclado, foco, guardia de cambios sin guardar, reflow al 200% mediante CSS zoom                                                                       |

Los adaptadores HTTP de `execution-flow.ts` simulan exclusivamente respuestas en el límite
del navegador; esa prueba no demuestra persistencia del demo online. Las pruebas de
PostgreSQL ejercitan los comandos de aplicación reales. El transporte de objetos y el
bootstrap de identidad del criterio con navegador usan adaptadores explícitos. Las fotos
de prueba se generan de forma determinista y no representan una visita real.

## Entorno y resultados

- Imagen oficial: `mcr.microsoft.com/playwright:v1.62.1-noble`.
- Node `24.19.0`; pnpm `11.24.0`.
- Reloj servidor/navegador: `2026-10-20T16:00:00.000Z`.
- Idioma `es-MX`; zona `America/Mexico_City` salvo escenarios que prueban otra zona.
- Capturas E2E: 360, 375, 768, 1280, 1440 y 1920 px; viewport de altura 900 px,
  captura de página completa. Autoría: 360/1280. Estrés adicional: etiqueta de 200
  caracteres sin espacios a 360 px, modificada sólo en el DOM para probar layout.
- Baselines de la galería: 375×812, 768×1024, 1280×800 y 1440×900.

| Control                              | Resultado                                                                                                                        |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Conflictos, sync y offline           | 75 pruebas en 14 archivos aprobadas                                                                                              |
| Autoría y protección modelo/versión  | 35 pruebas en 4 archivos aprobadas                                                                                               |
| Preparación y conservación de fotos  | 8 pruebas focalizadas en 3 archivos, incluidas 3 nuevas de preparación/red/revocación/error; incluidas también en el check final |
| Integración PostgreSQL órdenes       | 44 aprobadas; 2 criterios navegador omitidos en esa corrida, ejecutados aparte                                                   |
| Integración equipo y catálogo propio | 28 aprobadas; 1 criterio navegador adicional omitido y no ejecutado                                                              |
| Criterio navegador + PostgreSQL      | 2 aprobados (histórico y guiado); 44 pruebas fuera del filtro                                                                    |
| Playwright focalizado y capturas     | 56 aprobadas tras el fix de foto; 0 fallos/0 flaky, 2.1 min                                                                      |
| Axe pantallas e historias            | 117 aprobadas; reglas y umbrales originales                                                                                      |
| Autoría Playwright final             | 2 aprobadas, 360/1280, axe y guardia de navegación                                                                               |
| `pnpm check`                         | 221 archivos, 1748 pruebas, 23/23 tareas de tipos/dependencias y demás controles aprobados; exclusión temporal documentada abajo |
| Build / Storybook                    | Build final 14/14 tareas (18.348s); Storybook oficial final exit0                                                                |
| Baselines oficiales                  | 148 variantes verificadas en corridas 126 + 21 + 1; 108 actualizadas y 4 nuevas; revisión humana pendiente                       |
| CI completo                          | No ejecutado: no se ha publicado PR                                                                                              |
| Revisión UX humana                   | Pendiente antes de integrar                                                                                                      |
| Teléfono físico y guantes            | No realizada; pendiente                                                                                                          |

Los primeros intentos sin escalación de Docker fallaron por acceso al pipe de Docker Desktop;
la inspección escalada comprobó Docker `29.7.2` y la imagen oficial local. No se considera
aprobada una suite que no llegó a ejecutar pruebas por ese motivo.

Los contadores, comandos, alcance y límites quedan en [results.json](results.json).
Los reportes HTML, trazas y logs brutos permanecen en `tmp/uxd25-*`; no son la única
fuente de evidencia porque los logs están ignorados por Git.

## Inspección visual y hallazgos corregidos

La inspección de agente revisa capturas completas y diferencias; no equivale a aprobación
UX humana. Se comprobaron jerarquía, texto largo, cuatro apartados, estado de conexión,
lecturas/unidades, firma, fotos, ausencia de consumo implícito y acciones persistentes.
El ancho de lectura se limita en escritorio; las opciones se distribuyen sin recortes
en móvil y tableta. El contenido fluye bajo la barra fija al desplazar; las pruebas
comprueban la visibilidad y el punto de interacción de los botones frente al shell.

Durante la verificación se detectaron y corrigieron:

- Solapamiento inicial de la barra de acciones con el shell móvil/demo.
- Enlace de progreso parcialmente cubierto al reabrir: cabecera compacta y foco/desplazamiento
  explícitos después de transiciones; axe volvió a pasar sin excepciones.
- Botones de autoría que desbordaban a 360 px: columnas encogibles y etiquetas con salto.
- La preparación de una foto online no bloqueaba navegación y una desconexión desmontaba
  su estado: guardia desde la selección y montaje preservado durante red/busy.

Las fallas iniciales de selectores por etiquetas duplicadas se corrigieron usando roles
y regiones reales. Se conservaron las comprobaciones de foco, desplazamiento, recarga,
protección de cambios, versión e idempotencia.

## Evidencia para revisión

[visual-manifest.json](visual-manifest.json) enumera las 112 baselines cambiadas/nuevas
y las 16 capturas de evidencia con dimensiones, SHA-256, inspector de agente y observaciones.
Todos sus hashes se comprobaron contra los archivos finales. La aprobación UX humana sigue pendiente.

La comparación inicial de 148 variantes encontró 36 iguales, 108 diferencias intencionales
y 4 baselines nuevas. Se inspeccionaron antes de promover. La verificación con el último
ajuste de fotos obtuvo 126 aprobadas, 11 diferencias del wrapper de fotos y 11 errores
`ENOENT` por recompilar Storybook simultáneamente. Con Storybook estable y las diferencias
inspeccionadas, la repetición aprobó 21 de 22; el único caso restante fue técnico a 1440 px,
que generó la misma diferencia de fotos y pasó al repetirlo después de revisarla.
Así, las 148 variantes están verificadas mediante 126 + 21 + 1 aprobaciones; no se afirma
una única corrida de 148 aprobadas. No quedaron fallas visuales sin resolver.

Las capturas guiadas y de zoom enlazadas corresponden a la regresión final de 56 pruebas,
posterior al ajuste de fotos. La autoría corresponde a su corrida final de 2 pruebas.

- [Guiado vacío 360](img/uxd25-guiado-vacio-360.png),
  [375](img/uxd25-guiado-vacio-375.png), [768](img/uxd25-guiado-vacio-768.png),
  [1280](img/uxd25-guiado-vacio-1280.png), [1440](img/uxd25-guiado-vacio-1440.png),
  [1920](img/uxd25-guiado-vacio-1920.png).
- [Captura con Otro y anomalía 360](img/uxd25-guiado-capturado-360.png),
  [375](img/uxd25-guiado-capturado-375.png), [768](img/uxd25-guiado-capturado-768.png),
  [1280](img/uxd25-guiado-capturado-1280.png), [1440](img/uxd25-guiado-capturado-1440.png),
  [1920](img/uxd25-guiado-capturado-1920.png).
- [Autoría 360](img/uxd25-autoria-360.png), [1280](img/uxd25-autoria-1280.png),
  [reflow CSS 200%](img/uxd25-zoom-200.png) y
  [estrés de etiqueta sin espacios](img/uxd25-label-200.png).

Los ejemplos son ficticios. La captura con datos usa dobles HTTP explícitos para observar
el formulario; el criterio PostgreSQL separado comprueba la persistencia y cierre reales.

## Reproducción focalizada

Después de compilar Storybook, estos filtros se ejecutaron dentro de la imagen oficial
con el entorno congelado definido por `playwright.config.ts`:

```bash
pnpm exec playwright test --project=maintenance --project=maintenance-offline \
  'execution.spec.ts|uxd-guided-execution.spec.ts|offline-field.spec.ts|offline-shell.spec.ts|route-download.spec.ts|lifecycle.spec.ts|connectivity.spec.ts|guided.spec.ts'
pnpm exec playwright test --project=maintenance --grep 'UXD-25 autoría'
pnpm exec playwright test --project=accessibility \
  --grep 'Ejecutar orden|Revisar cierre|Revisión de la ejecución|Ejecución guiada|Editor de orden descargada|Mantenimiento/Ejecución y cierre|Administración ICE24 · Detalle de plantilla'
pnpm exec playwright test --project=visual \
  --grep 'Ejecutar orden|Revisar cierre|Revisión de la ejecución|Ejecución guiada|Editor de orden descargada|Administración ICE24 · Detalle de plantilla'
ICE24_BROWSER_TESTS=1 node node_modules/vitest/vitest.mjs run \
  --config vitest.integration.config.ts tests/integration/work-orders.test.ts \
  --testNamePattern criterio
```

## Preservación y límites

Los cambios locales previos en `apps/private-web/next-env.d.ts`, `apps/private-web/public/sw.js`,
`.impeccable`, el plan y los prompts se excluyen de la implementación. La copia original
de los dos archivos generados quedó en `tmp/uxd-25-original` para restituir su contenido
si una herramienta los regenera. Sus hashes originales fueron verificados al terminar.

Preservación comprobada al cierre: `next-env.d.ts` y `public/sw.js` se restauraron y sus
SHA-256 coinciden con las copias iniciales, respectivamente
`0F70629890B72A0A82E91972CC032C04B658B26C265373CB711CF576BFBF8FCC` y
`AD716529C30F4EFF02ED5E29B84904B6C4B62A5B483BB061AA84F37E20BD7600`.
`.prettierignore` quedó sin diferencias. El `pnpm check` final usó únicamente una exclusión
temporal del formateador para `.impeccable/`, cuyos dos archivos ajenos ya tenían diferencias
de formato; se restauró el archivo de exclusiones en `finally`. No se rebajó ningún control
de código ni de UI. La ejecución sin esa exclusión no se presenta como aprobada.

La evidencia de Playwright demuestra comportamiento automatizado y presentación en Chromium.
No sustituye el uso de un teléfono físico, luz de campo o guantes. La aprobación UX de
baselines y el CI completo siguen siendo condiciones previas a integrar.
