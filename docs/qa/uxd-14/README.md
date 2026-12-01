# UXD-14 · Ajustes visuales

Rama: `codex/uxd-14-ajustes-visuales`, creada desde `main` (`2eb2cf0`).
Revisión final: 28 de noviembre de 2026.
Integración con UXD-09: 29 de noviembre de 2026, sobre `main` (`282081b`).

Este cambio comparte un marco centrado de 100rem entre páginas y texto de grupo.
La variante de lectura limita sus hijos a 60rem desde el mismo borde izquierdo.
Resumen conserva tablas accesibles y resúmenes de texto, usa pistas visibles incluso
con valor cero y muestra los tickets como proporción del total del día. Los datos
«1 de 1» y «10 de 10» ocupan ambos el 100%; el texto expresa la cantidad.

Los escenarios «Operación con un registro» y «Operación con pocos registros» se
eligen en el selector existente de Mantenimiento y offline del panel Demo. El demo
por defecto y «Operación con actividad» conservan sus datos. Las expectativas de
las pruebas demo anteriores no se modificaron.

## Evidencia antes y después

Mismo reloj demo (`2026-10-20T16:00:00Z`), idioma es-MX, zona America/Mexico_City,
Chromium del contenedor oficial `mcr.microsoft.com/playwright:v1.62.1-noble`.
Ventanas de 1600×1000 y 1920×1000. Las páginas se capturan completas; para el menú
se captura el elemento lateral dentro de esas ventanas. Se usan datos ficticios.

| Pantalla            | Ancho | Antes                          | Después                       |
| ------------------- | ----- | ------------------------------ | ----------------------------- |
| Resumen             | 1600  | [PNG](before/resumen-1600.png) | [PNG](after/resumen-1600.png) |
| Resumen             | 1920  | [PNG](before/resumen-1920.png) | [PNG](after/resumen-1920.png) |
| Sucursales          | 1600  | [PNG](before/lista-1600.png)   | [PNG](after/lista-1600.png)   |
| Sucursales          | 1920  | [PNG](before/lista-1920.png)   | [PNG](after/lista-1920.png)   |
| Detalle de sucursal | 1600  | [PNG](before/detalle-1600.png) | [PNG](after/detalle-1600.png) |
| Detalle de sucursal | 1920  | [PNG](before/detalle-1920.png) | [PNG](after/detalle-1920.png) |
| Menú                | 1600  | [PNG](before/menu-1600.png)    | [PNG](after/menu-1600.png)    |
| Menú                | 1920  | [PNG](before/menu-1920.png)    | [PNG](after/menu-1920.png)    |

## Revisión individual en cinco anchos

120 capturas: 75 páginas y menú, 15 escenarios con 0/1/3 registros, 10 estados
sin permiso y 20 excepciones de ejecución/enlaces, en 360, 768, 1280, 1600 y 1920.
Todas se abrieron individualmente;
las seis regeneraciones que diferían del primer lote se revisaron de nuevo.
Los PNG definitivos usan el prefijo `uxd14-` en `tests/visual/__screenshots__/`.

- [Resumen, listas y detalles](review-charts.md).
- [Archivos, avisos, suscripción, auditoría y cuenta](review-layouts.md).
- [Perfil, trabajos, administración, mantenimiento y menú](review-shell.md).
- [Escenarios con pocos registros](review-sparse.md).
- [Estados sin permiso y revisión de regeneraciones](review-final.md).
- [Excepciones de ejecución y enlaces](review-exceptions.md).
- [Nombres exactos de las capturas de excepciones regeneradas](capturas-excepciones.md).

Las aserciones de Playwright comparan el borde del título con el del grupo,
comprueban el máximo de 1600px, el centrado a 1920, el gutter y la ausencia de
desborde horizontal. Las capturas de página completa en móvil incluyen elementos
fijos en la posición de su viewport; el mensaje vacío de máquinas se corrigió para
que use la tarjeta completa.

## Verificación

- 196 archivos / 1445 pruebas unitarias pasan en Linux. Incluyen @ice24/ui y
  private-web; se volvió a ejecutar Resumen tras corregir el vacío de máquinas.
- Lint sin advertencias, formato, typecheck, typecheck:review y controles de
  dependencias, infraestructura, identidad, colores, contraste y catálogo.
- 121 casos focalizados pasan sin actualizar capturas: los cinco anchos, estados
  vacíos, pocos registros, excepciones y selección real desde el panel Demo.
- Pasa la prueba de teclado actualizada. El error de consulta usa un UUID válido
  sin registro para cubrir la segunda rama de ejecución.
- Ocho pares de capturas del PR generados correctamente (16 PNG).
- Build final: 14 tareas correctas. Typecheck: 23 tareas correctas y
  `typecheck:review` sin errores.
- Suite general de UI de la ronda inicial: 4245 casos correctos, 2 intermitentes
  que pasaron al reintentar y 3 fallidos. La ejecución había cargado la versión antigua de la
  prueba de teclado; su versión autorizada pasó por separado. Los otros dos
  fallos eran expectativas de Suscripción que exigían 960px. Ya se corrigieron
  con autorización en `uxd-base-common.spec.ts` y `uxd-polish.spec.ts`: comparan
  margen y ancho con Resumen y conservan plan e historial lado a lado.
- Ronda aprobada del 29 de noviembre: 60/60 casos correctos en el contenedor
  oficial de Playwright, sin reintentos ni actualizar capturas. Se ejecutaron
  completos `uxd-base-common.spec.ts`, `uxd-polish.spec.ts` y `keyboard.spec.ts`.
  Lint, formato y `typecheck:review` correctos. No se volvió a ejecutar la suite
  general ni se declara completamente verde.
- Las dos pruebas intermitentes observan dos elementos `main` durante una
  transición. Centro de trabajos pasó de nuevo por separado. La de retorno a
  una fila de la plantilla de Máquinas volvió a fallar al ejecutarse en paralelo
  con la suite general, pero pasó 3/3 veces sin reintentos de forma aislada;
  también pasó 3/3 en `main` (`2eb2cf0`). Se documenta esta intermitencia sin
  atribuirla a una regresión ni considerarla demostrada como preexistente.

Las capturas se regeneran dentro del contenedor con `--update-snapshots=all`.
Comandos principales ejecutados allí:

```sh
pnpm test
pnpm typecheck
pnpm typecheck:review
pnpm test:ui -- --project=accessibility uxd-visual-adjustments --update-snapshots=all
pnpm test:ui -- --project=accessibility uxd-visual-adjustments --workers=3
pnpm test:ui -- --update-snapshots=all --grep-invert 'Configuración de cuenta · Usuarios|UXD-14|sparse demo scenarios' --workers=6
```

La última ejecución de esa ronda cubrió la suite general y evitó repetir el bloque
focalizado. Las capturas de Usuarios se excluyeron hasta la fusión de UXD-09.

## Dependencia de UXD-09

Tras el aviso de la fusión de #92 se hizo `git fetch origin` y `git rebase origin/main`
sin conflictos, sobre `282081b`. `demo/api.ts` conserva `operationRecordLimit` para
`operation-single` / `operation-small`, `demoAdministrationResponse` y `canDelegateRole`.
El workflow coincide con main y mantiene los cuatro grupos incorporados por #94.

Se compararon 36 casos en el contenedor oficial de Playwright antes de actualizar
referencias. Solo se regeneraron los fallidos con `--last-failed --update-snapshots=changed`:

- 21 PNG de Configuración · Usuarios: normal, lectura, vacío, solo lectura, carga,
  error y sin conexión, en 375/1280/1440.
- 2 PNG de Cola local sin conexión: 375 y 1440.

La primera verificación con `--update-snapshots=none` terminó con 35 casos correctos
y uno intermitente que pasó al reintentar: Máquinas · Cargando a 375. Su PNG no cambió.
Sucursales · Cargando a 375 también pasó y conservó su referencia, al igual que
Usuarios a 768 y Cola local sin conexión a 768/1280.

La ejecución completa de CI `46357022994` confirmó correctos los grupos 1/4 y 2/4,
la evidencia UX y el CI de código. Los grupos 3/4 y 4/4 fallaron únicamente en 32
capturas: 30 de invitación y fichas de Usuarios a 1280/1440, y los dos estados de
carga de Máquinas/Sucursales a 375. No falló `uxd-summary.spec.ts:104`.

El 30 de noviembre se regeneraron exclusivamente esos 32 PNG en el contenedor,
para un total de 55 actualizados después del rebase. Las diferencias de Usuarios
corresponden al menú lateral. En los dos estados de carga, `review-page.ts` espera
que el botón móvil de filtros se habilite; en Máquinas espera también el contador
de alertas, mientras la petición de datos sigue pendiente. No cambia el producto.
La verificación final pasó 44/44 casos y cinco repeticiones de cada estado de carga
(10/10), con `--update-snapshots=none --retries=0`; lint y tipos correctos.

Pasaron 103 pruebas unitarias de `api.test.ts`, `administration.test.ts` y
`summary-fixtures.test.ts`, además de lint, formato y `typecheck:review`.
Los resultados de la suite completa se consultan en los checks del PR #93.

`.storybook/preview.ts` únicamente agrega los viewports de 1600 y 1920 para
inspección manual; conserva los viewports previos y la configuración de axe.

Antes de agregar archivos al commit se restauró `apps/private-web/public/sw.js`;
`docs/qa/phase-5|6` no presenta cambios. El cambio local previo de `next-env.d.ts`
se conserva intacto y queda fuera del commit.

## Ampliaciones aprobadas

- `apps/private-web/src/features/work-orders/execution-page.tsx`: **ampliación
  aprobada: solo ancho**. Sus dos estados conservan `main-content`, textos,
  acciones y espaciado vertical; usan lectura dentro del marco común.
- `apps/private-web/src/features/navigation/deep-link-prompt.tsx`: **ampliación
  aprobada: solo ancho**. Conserva `main-content`, la clase `deep-link`, textos,
  permisos, acciones y espaciado vertical.
- `tests/e2e/accessibility/keyboard.spec.ts`: **ampliación aprobada: la prueba tenía
  14 pasos fijos; ahora recorre el menú real**. Solo cambia la prueba indicada:
  enlaces visibles del DOM, salida al terminar o abandonar el menú, tope de
  enlaces + 10, foco visible en cada parada y orden Archivos privados → Mi cuenta.
  Se conservan las comprobaciones explícitas de Máquinas, Avisos y Archivos
  privados; no cambian `open`, `focused` ni las demás pruebas.
