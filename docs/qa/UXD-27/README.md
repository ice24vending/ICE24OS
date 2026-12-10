# UXD-27 — Componentes y refacciones

## Actualización de baselines del PR #115

El 9 de diciembre de 2026 se regeneraron exclusivamente **17 baselines existentes** en `mcr.microsoft.com/playwright:v1.62.1-noble`, con los datos demo y reloj congelados del proyecto. Resultado: **17/17 pruebas aprobadas**, código 0 (28.2 s). No se ejecutó la suite UI completa.

- `configuracion-cuenta-modelo`: Normal Dueño, Cuenta en modo lectura y Solo lectura Auditor, cada uno a 375, 768, 1280 y 1440 px (12 PNG). Esta ruta no tiene variante de 1920 px.
- `uxd14-administracion-ice24`: 360, 768, 1280, 1600 y 1920 px (5 PNG).

Se inspeccionaron individualmente las 17 capturas: panel «Componentes y refacciones» completo, sin recortes del catálogo, desbordamiento horizontal visible ni estados de carga. En tableta el texto se ajusta en varias líneas dentro de las columnas. No se modificaron otras baselines, pruebas ni tolerancias. El acumulado de UXD-27 queda en **65 baselines existentes actualizadas y 16 nuevas**; el inventario de abajo documenta la ejecución inicial de 48 existentes y 16 nuevas.

```sh
node scripts/ui-quality/run.mjs -u --update-snapshots=all --project=visual --project=accessibility tests/visual/screens.visual.ts tests/e2e/accessibility/uxd-visual-adjustments.spec.ts --grep 'Configuración de cuenta . Frecuencias por modelo|administracion-ice24: shared frame'
```

El PR #115 permanece en borrador. La nueva ejecución de CI y la aprobación UX humana siguen pendientes; la inspección técnica no las sustituye. Se conservan los archivos ajenos y las exclusiones indicadas por el usuario.

## Actualización para publicación

Por instrucción posterior del usuario se incluye `/.impeccable/` en `.gitignore`. El bloqueo de formato descrito en el registro histórico de abajo quedó resuelto: **pnpm check completo aprobado**, código 0, 224 suites y 1,754 pruebas. No se repitieron E2E ni capturas. Se autorizaron commit con hooks, push y PR contra main; siguen pendientes la fuente del catálogo real, CI completo y aprobación UX de baselines. Sin fusión ni despliegue.

## Registro de implementación y validación previa

Fecha de trabajo: 9 de diciembre de 2026 (America/Mexico_City).
Rama: `codex/uxd-27-componentes-refacciones`.
Base verificada tras fetch: `origin/main`, `b26e24fe85d01b0d6e7fb50031262a193743e607` (UXD-20 a UXD-25 integrados). Commits propios: ninguno; los cambios quedan locales. El hook de pre-commit exige format:check, bloqueado por los archivos ajenos indicados abajo, y no se omitió. No se abrió PR, publicó rama, fusionó ni desplegó. UXD-26 queda fuera del cambio.

## Alcance implementado

- Catálogo existente: componentes ICE24 y propios de la cuenta con procedencia, descripción e ícono; filtro por modelo/procedencia/búsqueda y selector Todos/Refacciones.
- Un panel para consultar, crear, editar y retirar; confirmación de descarte, estado pendiente, conservación de borradores ante error y aplicación inmediata de la respuesta confirmada para no reabrir una versión anterior.
- ICE24 administra entradas oficiales con MFA. El Dueño administra las propias. Permisos, cuenta activa y ámbito se comprueban en servidor; la interfaz sólo presenta las acciones permitidas. La selección y ficha de máquina muestran descripción e ícono además de la procedencia.
- Edición con versión esperada, clave idempotente y auditoría. Retiro lógico; no se borran instalaciones ni historial.
- Demo operable durante la sesión: crear/editar/retirar y agregar componentes modifica su estado ficticio y respeta cuenta, rol, MFA, compatibilidad y versión. No representa una carga del catálogo real.

## Inventario y decisión del modelo

`equipment.catalog_entries` ya relaciona entradas con el ámbito OFFICIAL o ACCOUNT y la cuenta propietaria. `technical_models` contiene los modelos. Las versiones de plantilla referencian componentes por ID; las actividades tienen `plannedParts` con código, nombre, cantidad y unidad congelados.

Una refacción es **el mismo componente** marcado `isSparePart`: no se agrega otro tipo de entidad ni catálogo. Se guardan `description`, `iconKey`, `compatibleModelIds`, `partNumber` y `supplier` en el JSON existente con contratos estrictos. La refacción requiere nombre, descripción y al menos un modelo compatible. Número de parte y proveedor son opcionales; proveedor es texto, sin entidad de proveedores. La compatibilidad se valida contra modelos activos y al asociar componentes a máquinas o publicar/editar definiciones.

No hay compras, existencias, precios, carga de imágenes ni datos técnicos reales nuevos. No se añade migración. Los contratos HTTP y su OpenAPI se derivan de Zod; se añadieron PATCH y retiro del catálogo oficial, y la consulta paginada de entradas propias tiene una lista estricta de parámetros en el BFF.

## Compatibilidad e historia

`ACCOUNT_CATALOG_DATA_VERSION` pasa a 2. Las lecturas conservan versiones 1 y 2 y filas sin versión. Sin metadatos, el servidor devuelve ícono genérico, `isSparePart=false` y compatibilidad sin especificar; los datos opcionales no se inventan. No se hizo backfill.

Una lista vacía de modelos significa **sin especificar**, para conservar la operabilidad de registros anteriores. Una lista declarada restringe las asociaciones nuevas. Cambiar el catálogo no reescribe definiciones publicadas, órdenes ni paquetes offline. `plannedParts` sigue siendo previsión congelada y nunca se convierte en consumo. UXD-25 no depende de estos metadatos.

## Biblioteca de íconos

Claves permitidas: `generic`, `filter`, `lamp`, `condenser`, `pump`, `valve`, `compressor`, `tank`. Filtros, UV, condensadores, compresores y depósitos ya aparecen en los fixtures existentes; bombas y válvulas forman parte del alcance aprobado. No se infieren claves a partir de nombres antiguos.

Se extiende Icon de packages/ui: SVG lineal de 24×24, trazo 2, extremos redondeados y currentColor. No hay carga de archivos ni URLs. Los íconos de catálogo son decorativos y siempre acompañan nombre/texto. [Inventario de los 44 consumidores directos y variantes](icon-consumers.md). La historia Juego recorre ICON_NAMES y muestra también las claves nuevas.

## Archivos principales

- Contratos: `packages/contracts/src/equipment.ts`.
- API: `catalog-metadata.ts`, `account-catalog.store.ts`, `templates.store.ts`, `machine-components.store.ts` y controladores de equipment.
- UI: `features/equipment/catalog-panel.tsx`, `catalog-metadata.tsx`, configuración de cuenta/máquina, vistas ICE24 y BFF equipment.
- Demo: `server/demo/catalog.ts`, `equipment.ts` y `machine-detail.ts`.
- Íconos: `packages/ui/src/components/base/icon.tsx`.

## Validación

| Control                                                                                                        | Resultado                                                                                                                             | Evidencia                                                                                                  |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| pnpm test                                                                                                      | 224 suites, **1,754 pruebas aprobadas**                                                                                               | [Log](evidence/unit-complete.log)                                                                          |
| Integración, ICE24_BROWSER_TESTS=1: account-catalog, equipment, machine-components, components-ui, work-orders | **90/90 aprobadas**, sin omisiones; PostgreSQL real y navegador                                                                       | [Log](evidence/integration-final.log)                                                                      |
| pnpm build                                                                                                     | **14/14 tareas aprobadas**                                                                                                            | [Log](evidence/build-close.log)                                                                            |
| Storybook                                                                                                      | Compilado con éxito dentro del contenedor oficial; Juego y matriz de Iconos revisados                                                 | [Captura](evidence/iconos.png)                                                                             |
| pnpm lint                                                                                                      | Aprobado, cero warnings permitidos                                                                                                    | [Log](evidence/lint-close.log)                                                                             |
| pnpm typecheck / typecheck:review                                                                              | **23/23 tareas** y revisión aprobadas                                                                                                 | [Tipos](evidence/typecheck-close.log), [revisión](evidence/review-close2.log)                              |
| check:boundaries / infra / identity                                                                            | Aprobados: 14 workspaces sin ciclos y contratos de infraestructura/identidad                                                          | [Boundaries](evidence/boundaries.log), [infra](evidence/infra.log), [identity](evidence/identity.log)      |
| check:colors / contrast / catalog                                                                              | Aprobados: 387 archivos, 88 pares de contraste, 61 componentes del catálogo UI                                                        | [Colores](evidence/colors.log), [contraste](evidence/contrast.log), [catálogo](evidence/catalog-check.log) |
| pnpm check                                                                                                     | **No aprobado**: format:check falla sólo en dos archivos previos de .impeccable. Los controles posteriores se ejecutaron por separado | [Log](evidence/check-close.log)                                                                            |
| Prettier sobre archivos propios                                                                                | Aprobado                                                                                                                              | [Log](evidence/format-scope.log)                                                                           |
| Recorridos UI pertinentes                                                                                      | **100/100 aprobados**: catálogo, equipment-demo, ficha de máquina, ICE24, ajustes integrales y teclado                                | [Log](evidence/accessibility-final.log)                                                                    |
| Capturas finales de catálogo y ficha en seis anchos, con texto largo y zoom                                    | **7/7 recorridos aprobados** tras corregir tableta                                                                                    | [Log](evidence/captures-final.log)                                                                         |
| Generación de baselines + axe de pantallas e historias de iconos                                               | **319/319 aprobadas**                                                                                                                 | [Log](evidence/baselines-update.log)                                                                       |
| Comparación final de baselines, sin actualizaciones                                                            | **184/184 aprobadas**, código de salida 0                                                                                             | [Log](evidence/visual-final.log)                                                                           |

La primera comparación visual tuvo 116 aprobadas y 60 diferencias esperadas (12 capturas nuevas y 48 existentes afectadas). La inspección detectó además columnas demasiado estrechas en tableta: se corrigió la ficha antes de aceptar sus nuevas capturas. Se agregaron cuatro capturas de la biblioteca de íconos. [Inventario completo de 48 baselines actualizadas y 16 nuevas](baselines.md).

Las pruebas de integración comprueban autorización por cuenta y ámbito, MFA, versión esperada, auditoría, retiro, compatibilidad por modelo, lectura de registros antiguos y asociación a máquinas. La prueba de órdenes compara la definición y el paquete descargado completos antes/después de modificar metadatos del catálogo.

Comandos reproducibles de UI (en Windows usan el contenedor oficial):

```sh
pnpm test:ui -- --project=accessibility tests/e2e/accessibility/catalog.spec.ts tests/e2e/accessibility/equipment-demo.spec.ts tests/e2e/accessibility/uxd-machine-detail.spec.ts tests/e2e/accessibility/uxd-ia.spec.ts tests/e2e/accessibility/uxd-integral-adjustments.spec.ts tests/e2e/accessibility/keyboard.spec.ts
pnpm test:ui -- --project=visual --grep 'Catálogo · Componentes y refacciones|Configuración de cuenta · Componentes y frecuencias|Ficha de máquina · Componentes|Administración ICE24|Íconos de catálogo|Matriz · Iconos'
```

La ejecución usó ese mismo contenedor reutilizado después de scripts/ui-quality/container.sh, con pnpm exec playwright test. Un wrapper temporal terminó inicialmente con error de fin de línea CRLF después de que Playwright aprobara las 319 pruebas; se corrigió el wrapper para verificar el código de salida de la comparación final. No se modificó el runner del proyecto.

No se ejecutó la totalidad de suites UI y de integración ajenas a este alcance; el CI completo remoto sigue pendiente antes de integrar.

## Evidencia visual

Contenedor oficial: `mcr.microsoft.com/playwright:v1.62.1-noble`; Node 24.19.0, Playwright 1.62.1. Reloj de servidor y navegador congelado en 2026-10-20T16:00:00Z, zona America/Mexico_City y datos demo. No se cambiaron tolerancias, reglas de axe ni cobertura existente.

Los recorridos esperan hidratación y el resultado real de cada operación. Cubren 360, 375, 768, 1280, 1440 y 1920 px; teclado/Escape, devolución de foco, descarte con conservación de borrador, texto largo, reflujo a 640 px y texto al 200%, sin desbordamiento horizontal. Los paneles tienen desplazamiento interno para acceder a todos sus campos y al botón de guardar.

Capturas: [360](evidence/catalogo-360.png), [375](evidence/catalogo-375.png), [768](evidence/catalogo-768.png), [1280](evidence/catalogo-1280.png), [1440](evidence/catalogo-1440.png), [1920](evidence/catalogo-1920.png), [ficha en tableta](evidence/ficha-componentes-768.png), [captura hasta Guardar](evidence/captura-refaccion-final-375.png) y [texto 200%](evidence/zoom-texto-200.png). Baselines nuevas: Catálogo · Refacciones, Detalle ICE24 y Crear componente propio. Baselines afectadas: configuración de cuenta/componentes, ficha de máquina/componentes y administración ICE24. Las diferencias se comparan antes de actualizar y se vuelve a ejecutar la regresión después.

## Pendientes reales y conservación

- Falta la fuente aprobada del catálogo real de ICE24 y de cada Dueño: descripciones, compatibilidades y datos opcionales. No se cargaron ni inventaron registros reales.
- CI completo remoto y aprobación UX humana de baselines pendientes antes de integrar; no hay PR ni push por instrucción expresa.
- `pnpm check` se detiene en format:check por dos archivos ajenos preexistentes de .impeccable (critique/2026-12-04T01-27-48Z__apps-private-web.md y hook.cache.json). Se conservan y los controles siguientes se ejecutan por separado.
- Se preservan .impeccable, el plan y docs/backlog/uxd-prompts. next-env.d.ts y public/sw.js se restauran desde copias byte a byte de su contenido inicial después de las herramientas. Permanecen fuera de los archivos de implementación. Sus SHA-256 coinciden con los registrados al comenzar: [evidencia](evidence/preserved-files.txt).
