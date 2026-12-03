# UXD-17 · Órdenes claras y revisión visible

Rama `codex/uxd-17-ordenes`, creada en su propio worktree desde `origin/main` actualizado,
SHA base `be3a8ac64c75b164f2f4b8986ec8aea2028afe9e` (UXD-15, #99). La base incluye UXD-16
(#98). Los cambios previos de `next-env.d.ts` y `public/sw.js` en el checkout original no se
trasladaron al worktree.

Diagnóstico de referencia, solo lectura: commit `76dc1267618f462cc5b8ec9d10db1464756f73b0`,
rama `codex/revision-jefes-uxd`, `docs/qa/revision-jefes-2026-12/README.md`. Esta entrega
resuelve las notas 6, 7 y 8, N9 y D; no importa la rama de diagnóstico ni sus matrices.

**Estado de la evidencia:** la verificación inicial de calidad se rectifica en el
seguimiento del PR #100, abajo. Compilación e integración aprobadas. La regresión
oficial dirigida terminó 31/31 sin reintentos sobre el código final. El gate completo
terminó **4.622 aprobados, nueve intermitentes y un fallo definitivo, exit 1, en 1,0 h**;
no está aprobado. La galería terminó **2.400 capturas y cero observaciones, exit 0**.
Las baselines dirigidas y las 12 capturas explicativas están generadas e inspeccionadas.
Los walkthroughs terminaron **12/12, exit 0**, con sus 12 vídeos verificados. La repetición
IA completa pasó 1/1 y los tres diagnósticos seriales de foco aprobaron; se registran
separados del gate fallido y no demuestran su causa ni una corrección. Código y pruebas
están en `b48bc0fe763222445f0bef6e86b748625c719b61`; documentación y evidencia acompañan
la entrega en un segundo commit. Permanecen por resolver la estabilidad de las incidencias
y la aprobación UX antes de integrar.

## Seguimiento del PR #100: variables CSS compartidas

La CI del commit `a9196cbf19991af8f674983f499a2dbd7567d3ce` terminó con **1.499 unitarias
aprobadas y una fallida**. `tokens.test.ts` solo aceptaba propiedades definidas en
`tokens.css` o en la misma hoja que las usaba. Rechazó `--shell-sticky-start` y
`--shell-sticky-end` en `work-orders.css`, aunque UXD-15 las declara en `navigation.css`.
El fallo se reprodujo localmente: es determinista, no una intermitencia. La afirmación
anterior de 1.500 unitarias aprobadas no acreditaba el CSS del commit entregado y se retira
para ese SHA. El log anterior `check-final.log` no debe usarse como validación de ese commit.

La corrección reúne primero las declaraciones de todas las hojas que ya examina el
validador y después comprueba sus usos. No cambia CSS de producto ni los valores medidos
por el shell. La prueba de tokens pasa **16/16**; un control negativo temporal confirmó
que una variable inexistente sigue produciendo un fallo, y el archivo temporal se retiró.
Logs: `tmp/uxd17/tokens-before-fix.log`, `tokens-negative-probe.log` y `tokens-after-fix.log`.

Sobre el validador corregido y formateado se ejecutó de nuevo **`pnpm check`, exit 0**:
**199 archivos y 1.500 unitarias aprobadas**, formato, lint, 23 tareas de tipos y las
comprobaciones de límites, infraestructura, identidad, colores, contraste y catálogo.
El resultado nuevo está en `tmp/uxd17/check-token-fix-final.log`; no sustituye ni reinterpreta
el fallo reproducido del commit anterior. No se regeneraron baselines porque no cambia
la interfaz.

## Decisiones

1. **Marco y controles compartidos.** Se conserva `PageHeader` con `navigation` de UXD-15 y
   `MaintenanceNavigation`. El panel propio `<details>` se sustituye por `FilterPanel`:
   campos visibles desde 768 px y plegados en móvil detrás de «Filtros (n)». El formulario
   ocupa el ancho disponible del panel. No se crea otro marco ni componente de filtros.
2. **Selector Lista/Tablero compacto.** Se conserva `ViewSwitcher` y sus radios nativos en
   una barra flex con ancho de contenido. La pantalla de lista deja de usar la clase
   heredada `tickets-screen`, cuyas reglas generales alteraban secciones, etiquetas,
   radios y `fieldset`. Detalle y creación conservan esa clase y sus estilos. El ajuste
   queda limitado a la composición de Órdenes, sin modificar el componente compartido
   ni reestilizar otros formularios.
3. **Filtros efectivos y borrador.** La consulta sigue aplicándose mediante «Aplicar
   filtros». El resumen y el contador del panel proceden de los filtros efectivos, no
   de lo que se está editando. «Cambios sin aplicar» distingue el borrador. «Limpiar
   filtros» permanece visible cuando el panel está plegado y cuando no hay resultados;
   conserva la vista elegida y la máquina impuesta por el contexto.
4. **Preferencia y paginación.** Lista/Tablero se conserva en `vista`, con precedencia
   de la URL sobre el almacenamiento local. Aplicar filtros y seguir a otra página
   conservan la vista; aplicar reinicia el cursor y mantiene el tamaño de página. El
   contexto sigue fijando la máquina y el alcance del técnico sigue limitando el
   responsable. Se mantiene la navegación existente al detalle y sus acciones. «Cargar más órdenes» espera la hidratación antes de habilitarse para que una pulsación temprana no parezca aceptada sin actualizar el listado.
5. **Seguimiento visible.** `completed`, `with_observations`, `nonconforming` y `corrected`
   aparecen en «Revisión y seguimiento», con sus estados textuales reales, cuando la
   consulta incluye esas órdenes. `cancelled` tiene un apartado «Anuladas» separado y
   plegado inicialmente, con contador, `aria-expanded` y `aria-controls`. El plegado se
   conserva al alternar Lista/Tablero. No se añade un estado `closed` ni una transición.
6. **Revisable no significa pendiente.** La acción `review` registra una revisión y puede
   conservar el estado. El grupo no se llama «pendientes» ni calcula un indicador de
   pendientes a partir de `state`. El demo incluye `OT-000005`, completada y ya revisada:
   la ejecución devuelve la revisión y el detalle su evento `WorkOrderReviewed`. La
   revisión pertenece a esa orden y no se traslada a otra al cambiar el contexto.
7. **Tablero contenido.** Las seis categorías de atención y seguimiento forman un carril
   horizontal, sin partirse en una segunda fila. Las columnas usan hasta 18 rem y conservan
   una continuación visible en móvil. La altura del carril se limita al área disponible del
   viewport, descontando las barras del shell, para mantener accesible el desplazamiento
   horizontal incluso en grupos largos. La región es enfocable para usar las flechas. Al
   recibir foco un enlace o acción, `scrollIntoView` con alineación cercana lo revela completo:
   la prueba detectó y corrigió un recorte de 16 px a 1920 que el desplazamiento nativo por
   foco no resolvía. En móvil se conserva el tablero elegido; Lista mantiene las tarjetas
   responsivas de `Table`. Anuladas queda fuera del carril.
8. **Mismos registros y prioridad.** Ambas vistas usan la misma colección, los mismos
   grupos y la misma ordenación dentro de cada grupo. Se conserva la prioridad crítica
   heredada del ticket de UXD-06B; las finalizadas no vuelven a Críticas. Ordenar una
   columna de Lista también determina el orden al pasar a Tablero.
9. **Un conteo de resultados.** «Mostrando X de Y órdenes cargadas en esta página» cuenta
   los registros desplegados, excluye las anuladas plegadas y distingue las órdenes
   cargadas de las ocultas tras «Cargar más órdenes». Añade «hay más páginas» solo si
   existe cursor. `items.length` no se presenta como total de la cuenta. Descargadas
   conserva su propio flujo y no recibe el conteo de la lista remota.

## Antes y después

«Después» describe la implementación. La comprobación visual y funcional del código final
se registra por separado en la tabla de verificación.

| Hallazgo               | Antes                                                                                        | Después                                                                                            |
| ---------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Nota 6: selector       | Las reglas generales de Tickets alteraban ancho, etiquetas y radios.                         | `ViewSwitcher` compartido en una barra compacta; la lista no hereda `tickets-screen`.              |
| Nota 7: filtros        | Panel propio abierto también en móvil; edición y consulta aplicada sin distinción.           | `FilterPanel` común, resumen efectivo visible, aviso de cambios sin aplicar y limpieza accesible.  |
| Nota 8/N9: seguimiento | Finalizadas y anuladas compartían «En revisión y cerradas», plegado inicialmente en Tablero. | «Revisión y seguimiento» visible y «Anuladas» separado y plegable en las dos vistas.               |
| Semántica de revisión  | El agrupamiento podía confundirse con trabajo pendiente de revisar.                          | Estados reales y fixture con revisión registrada, sin indicador de pendientes inventado.           |
| Tablero a 1280 px      | El autoajuste permitía que una columna saltara a otra fila.                                  | Carril horizontal contenido, columnas legibles, continuación visible y desplazamiento por teclado. |
| D: conteos             | «Órdenes en esta página» y «Mostrando» repetían cifras sin unificar qué se mostraba.         | Una frase distingue registros desplegados, cargados en la página y existencia de otra página.      |

## Archivos principales

- [Pantalla, filtros y conteos](../../../apps/private-web/src/features/work-orders/work-orders-screen.tsx),
  [carga de ruta](../../../apps/private-web/src/features/work-orders/work-orders-page.tsx).
- [Colección Lista/Tablero](../../../apps/private-web/src/features/work-orders/work-orders-collection.tsx),
  [estilos de Órdenes](../../../apps/private-web/src/features/work-orders/work-orders.css) y
  [estilos de filtros](../../../apps/private-web/src/features/maintenance/tickets.css).
- [Fixture y lectura demo](../../../apps/private-web/src/server/demo/work-orders.ts),
  [pruebas del demo](../../../apps/private-web/src/server/demo/work-orders.test.ts).
- [Pruebas de colección](../../../apps/private-web/src/features/work-orders/work-orders-collection.test.tsx),
  [pantalla](../../../apps/private-web/src/features/work-orders/work-orders-screen.test.tsx) y
  [ruta](../../../apps/private-web/src/features/work-orders/work-orders-page.test.tsx).
- [Recorridos UXD-17](../../../tests/e2e/maintenance/reliable-work-orders.spec.ts) y
  [matriz visual compartida](../../../tests/visual/ux-review.routes.ts).

## Verificación

Fecha de revisión: 2 de diciembre de 2026. Perfil: Dueño / Hielo Polar del Norte / Laura
Méndez. Reloj fijo: `2026-10-20T16:00:00Z`, zona `America/Mexico_City`. Anchos requeridos:
375, 390, 768, 1280, 1440 y 1920 px, además de tamaños, roles y estados de las suites
existentes.

| Comprobación                                     | Comando o alcance                                                                                                                                              | Resultado observado                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependencias antes de probar la web              | `pnpm turbo run build --filter="@ice24/private-web^..."`                                                                                                       | **Aprobada: cinco paquetes** compilados antes de iniciar las comprobaciones de la web.                                                                                                                                                                                                                                                                                     |
| Calidad del repositorio                          | `pnpm check`                                                                                                                                                   | **Corrección del PR #100 aprobada, exit 0:** formato, lint, 23 tareas de tipos y comprobaciones estáticas; **199 archivos y 1.500 unitarias**. Log nuevo: `tmp/uxd17/check-token-fix-final.log`. El resultado anterior se rectifica en el seguimiento del PR.                                                                                                              |
| Compilación de producción                        | `ICE24_STORAGE_ORIGIN=http://127.0.0.1:54329 pnpm build`                                                                                                       | **Aprobada, exit 0: 14/14 tareas** sobre el código final, 22,452 s. Log: `tmp/uxd17/build-final-verified.log`.                                                                                                                                                                                                                                                             |
| Integración                                      | `ICE24_BROWSER_TESTS=1 pnpm test:integration`                                                                                                                  | **Aprobada, exit 0: 24 archivos y 246 pruebas**, con PostgreSQL aislado y recorridos de navegador; 345,57 s. Log: `tmp/uxd17/integration.log`.                                                                                                                                                                                                                             |
| Regresión dirigida UXD-17 y controles accesibles | Contenedor oficial; `reliable-work-orders.spec.ts`, `uxd-order-controls.spec.ts` y capturas dirigidas de Lista/Tablero, sin actualizar baselines ni reintentar | **31/31 aprobados sin reintentos**, en 50,6 s, con el carril y la corrección de foco finales: 13 casos de comportamiento, seis de contraste/foco y 12 comparaciones visuales. Log: `tmp/uxd17/verified-targeted.log`. Los tres recorridos compartidos de la pasada oficial anterior también aprobaron.                                                                     |
| Flujos y roles compartidos                       | Asignación, ejecución, revisión, permisos por cuenta/sucursal/máquina y trabajo sin conexión                                                                   | Integración, tres recorridos oficiales compartidos y 12 walkthroughs complementarios aprobados. El gate completo conserva el fallo IA de Administración descrito abajo.                                                                                                                                                                                                    |
| Baselines dirigidas                              | Selección de 116 casos de Órdenes y revisión de ejecución, en `mcr.microsoft.com/playwright:v1.62.1-noble`                                                     | **84 PNG modificados y ocho nuevos**. La primera actualización aprobó 116/116 casos (`tmp/uxd17/baselines.log`); tras ajustar el carril, las 12 comparaciones dirigidas incluidas en la pasada de 31 casos aprobaron sin actualizar capturas. La comparación global terminó sin fallos visuales definitivos y con cinco casos visuales recuperados en su primer reintento. |
| Gate accesible y visual completo                 | Configuración oficial de `pnpm test:ui`, `--workers=8`, con cobertura, reglas de axe y tolerancias originales                                                  | **No aprobado, exit 1:** 4.632 pruebas distintas: **4.622 passed, nueve flaky y una failed**, en 1,0 h. Once intentos fallidos corresponden a diez pruebas distintas. Log: `tmp/uxd17/ui-full.log`; reportes preservados en `tmp/uxd17/full-ui-report/` y `tmp/uxd17/full-ui-test-results/`.                                                                               |
| Repetición aislada del caso IA                   | `pnpm exec playwright test --last-failed --workers=3 --retries=0`, mismo contenedor y servidor demo nuevo, sin cambios de producto                             | **1/1 aprobado sin retry**, 7,3 s (caso 5,3 s). `--last-failed` seleccionó una prueba y el número efectivo fue un worker. Completó cuenta y versión. Log: `tmp/uxd17/ui-last-failed.log`; reporte: `tmp/uxd17/last-failed-report/`. No modifica el resultado inicial del gate ni demuestra una corrección.                                                                 |
| Diagnóstico serial del retorno IA                | Tres ejecuciones instrumentadas del retorno al listado de cuentas, sin cambios de producto                                                                     | **3/3 aprobadas**, sin reproducir el fallo. La fila recibió foco en 163,1 / 147,7 / 170,6 ms desde el paso Volver. Artefactos: `tmp/uxd17/admin-return-focus-diagnostic/`; no demuestra causalidad ni una corrección.                                                                                                                                                      |
| Revisión manual complementaria                   | Teclado, foco, nombres accesibles, contraste real, etiquetas completas, desplazamiento contenido y superficies clicables                                       | Los seis casos oficiales de controles aprobaron foco y colores calculados; la regresión dirigida verifica geometría y acceso completo a controles. Se inspeccionaron las 12 capturas explicativas; las listas a 375/390/768 se recapturaron por viewport para representar correctamente las barras fijas.                                                                  |
| Galería                                          | `pnpm ux:snapshots` en el entorno oficial                                                                                                                      | **Completada, exit 0:** 2.400 capturas y cero observaciones en el manifest. Artefactos: `tmp/uxd17/ux-review-gallery/`; log: `tmp/uxd17/gallery.log`.                                                                                                                                                                                                                      |
| Recorridos                                       | `pnpm ux:walkthroughs` en el entorno oficial                                                                                                                   | **Completados, exit 0: 12 recorridos verificados**; los 12 vídeos enlazados existen. Índice: `tmp/uxd17/walkthroughs/index.html`; log: `tmp/uxd17/walkthroughs.log`.                                                                                                                                                                                                       |

La pasada dirigida de 31 casos y la compilación final verifican el último ajuste del carril
y la corrección de foco. El gate completo usó la configuración oficial con ocho workers y
la galería se ejecutó concurrentemente. No se cambiaron cobertura, tolerancias ni reglas
de axe. Esa concurrencia describe el entorno; no demuestra la causa de las incidencias.
Los hashes de 15 archivos fuente y 92 baselines coinciden entre el host y el contenedor
para el código y las pruebas del commit `b48bc0fe763222445f0bef6e86b748625c719b61`.

El manifest de la galería registra `sin git`: `/work` es una copia sin metadatos Git y el
log recoge ese aviso. Las 2.400 capturas y sus cero observaciones están preservadas; el
SHA se vincula mediante la comparación de archivos anterior, no mediante ese campo del manifest.

La regresión dirigida comprueba filtros efectivos frente a cambios sin aplicar; conservación
de `vista`, contexto, límite y cursor; selección por etiqueta y flechas; estados finalizados;
orden ya revisada; Anuladas; paridad de registros; prioridad crítica del ticket; conteos con
4 registros, más de 20, otra página y cero resultados. La evidencia de geometría dirigida permite
comprobar que la página no desborda y que Tab revela completo el enlace o la acción enfocada.

Los logs, reportes completos y matrices JSON se conservan como artefactos de CI o en
archivos locales ignorados. Registrar fallos iniciales, reintentos y limitaciones reales
sin presentar una repetición satisfactoria como si la primera ejecución fuera limpia.

### Contraste con colores renderizados

Las mediciones de `tmp/uxd17/functional-report/contrast-summary.json` corresponden a los
seis anchos de la regresión dirigida. El mínimo observado fue **4,05:1** para límites de
radios y selectores (`#71808f` sobre blanco), frente al mínimo requerido de 3:1.
Foco e indicador seleccionado (`#0455c4` sobre blanco) alcanzaron **6,77:1**. El texto de
radio alcanzó un mínimo de **14,57:1** (`#17212b` sobre `#e4f5fd`), y el del selector
**16,29:1** sobre blanco, frente a 4,5:1. Son colores calculados del control renderizado,
no solo una comprobación de tokens. Se conservan los JSON completos en artefactos locales.

### Ejecuciones nativas y evidencia de integración

Las pasadas nativas de desarrollo no fueron limpias: `browser-targeted.log` registra
7 aprobados y 6 fallidos; `browser-regression.log`, 47 aprobados y 3 fallidos;
`browser-final.log`, 13 aprobados y 9 fallidos. Durante ese trabajo se observó reutilización
de un servidor anterior y, en pasadas posteriores, respuestas 404 y fallos de estilos o
encabezados mientras coexistían el servidor de desarrollo y compilaciones de producción.
Esas condiciones limitan la evidencia del entorno nativo; no prueban por sí solas la causa
exacta de cada fallo. No se presenta ninguna de esas pasadas como aprobada.

La repetición dirigida en una copia aislada del contenedor oficial sí terminó **22/22 sin
reintentos**, incluidos los tres recorridos compartidos que habían fallado. Este resultado
confirma esos casos en el entorno oficial. Después del ajuste visual y la corrección de
foco, la pasada de **31/31 sin reintentos ni actualizar baselines** verificó el código final.
Ambas pasadas se distinguen del gate completo, que terminó con nueve casos intermitentes
y un fallo definitivo; los resultados dirigidos no sustituyen ese resultado global.

La integración regeneró 20 capturas históricas de fases 5 y 6. Se conservaron en
`tmp/uxd17/integration-evidence/` y se restauraron únicamente esos archivos versionados a
la base, para no incorporar evidencia de otro paso. Sus pruebas sí están incluidas en las
246 aprobadas. Las baselines oficiales de UXD-17 se gestionan por separado.

### Incidencias del gate completo

Playwright cerró con **4.622 passed, nueve flaky y una failed**. Se observaron once intentos
fallidos en diez pruebas distintas: nueve se recuperaron en retry #1 y Administración
falló también al reintentar. Las cinco diferencias visuales se recuperaron. No se cambiaron
código, baselines ni reglas entre los intentos. El detalle de trazas y rutas de artefactos
está en `tmp/uxd17/full-gate-incidents.md`, y los originales están preservados en
`tmp/uxd17/full-ui-test-results/`.

| Prueba distinta                                                                | Fallo observado                                                                                                                | Resultado del retry                               |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| Accesibilidad · Órdenes, tablero variado · 375 px                              | Axe `document-title`: faltó título válido durante el análisis; tablero montado.                                                | Aprobado, 5,2 s.                                  |
| Accesibilidad · UXD-00, volver conserva filtros (`uxd-base-common.spec.ts:92`) | El selector resolvió dos `main` con readiness false antes del retorno.                                                         | Aprobado, 10,8 s.                                 |
| Accesibilidad · UXD-00, fila ausente (`uxd-base-common.spec.ts:121`)           | El h1 Máquinas no recibió foco durante 15 s.                                                                                   | Aprobado, 7,5 s.                                  |
| Accesibilidad · UXD-13, trabajos conserva filtros (`uxd-ia.spec.ts:93`)        | Dos `main` Centro de trabajos con readiness false antes de entrar al detalle.                                                  | Aprobado, 13,8 s.                                 |
| Accesibilidad · UXD-13, cuenta y versión (`uxd-ia.spec.ts:110`)                | Al volver a cuentas, Hielo Polar del Norte no recibió foco en 15 s, línea 117; no llegó a versiones.                           | **Falló también:** original 28,8 s; retry 31,6 s. |
| Visual · Componentes y frecuencias, Cargando · 375 px                          | Skeleton y spinner frente a tarjeta Cargando; altura 951 frente a 891 px, 2.148 píxeles distintos.                             | Aprobado, 6,9 s.                                  |
| Visual · Sincronización, Fotos pendientes · 375 px                             | Primera foto en Error al sincronizar / Intentos 1 / Failed to fetch frente a Pendiente / Intentos 0; 19.803 píxeles distintos. | Aprobado, 14,2 s.                                 |
| Visual · Componentes y frecuencias, Cargando · 768 px                          | Skeleton y spinner frente a tarjeta Cargando; 3.409 píxeles distintos.                                                         | Aprobado, 5,2 s.                                  |
| Visual · Editor descargado, técnico con descarga real · 768 px                 | Abriendo datos protegidos frente al editor completo; altura 1.024 frente a 3.788 px, 47.944 píxeles distintos.                 | Aprobado, 11,2 s.                                 |
| Visual · Sincronización, Fotos pendientes · 768 px                             | Primera foto en Error al sincronizar / Intentos 1 / Failed to fetch frente a Pendiente / Intentos 0; 21.333 píxeles distintos. | Aprobado, 18,7 s.                                 |

El caso definitivo de Administración pertenece al flujo existente. `features/ice24/screen.tsx`
y `navigation/page-focus.ts`, `navigation/private-shell.tsx` y `navigation/return-focus.tsx`
están intactos frente a `be3a8ac`. En la traza del retry, el retorno y las consultas respondieron
200, sin errores JavaScript ni 404 observados. La fila ya existía unos 2,2 s después del clic,
pero no recibió foco. Al final había un `main` listo y la URL ya no tenía `volverA`.
La traza no identifica `activeElement` ni el instante en que se consumió ese marcador.
El fallback existente de 1.000 ms es una hipótesis pendiente de comprobar, no una causa
establecida. Tampoco se atribuye el fallo a la carga del contenedor.

La repetición aislada del caso completo cuenta y versión, mediante
`pnpm exec playwright test --last-failed --workers=3 --retries=0`, pasó **1/1 en 7,3 s**
(caso 5,3 s) en el mismo contenedor con un servidor demo nuevo, sin cambios de producto.
`--last-failed` seleccionó una prueba y se usó efectivamente un worker. Se preservan
`tmp/uxd17/ui-last-failed.log` y `tmp/uxd17/last-failed-report/`. Es una ejecución separada:
no convierte el gate inicial en aprobado ni establece causalidad o una corrección.

Los **tres diagnósticos seriales aprobaron** sin reproducir el fallo. Desde el paso Volver,
la fila y `ready=true` estuvieron disponibles a 158,8 / 144,4 / 167,0 ms; el marcador
se consumió a 159,7 / 145,5 / 168,3 ms y el foco llegó a la fila a 163,1 / 147,7 / 170,6 ms.
Son tiempos aproximados medidos al recibir los eventos instrumentados. El retorno RSC
respondió 200 en las tres ejecuciones, hubo como máximo un `main` y no se observó foco
fallback al main ni consumo anterior a la existencia de la fila. Los JSON, eventos y
capturas están en `tmp/uxd17/admin-return-focus-diagnostic/`, incluido
`analysis-summary.json`. Estos resultados no confirman la hipótesis del fallback de
1.000 ms ni demuestran una corrección. La estabilidad del comportamiento sigue pendiente.

Los **12 walkthroughs oficiales terminaron con exit 0** y se verificó que los 12 vídeos
del índice `tmp/uxd17/walkthroughs/index.html` existen. Cubren ejecución, reapertura y
corrección; preparación y descarga de ruta; conflicto y trabajo en campo sin conexión;
ficha de máquina desde mantenimiento; vencidas; revisión de mantenimiento y offline;
ticket con foto y conversión de ticket a orden. El índice distingue los recorridos con
servicios simulados y las simulaciones P0 de los que utilizan IndexedDB y service worker
reales. Log: `tmp/uxd17/walkthroughs.log`.

## Capturas explicativas

Se incluyen **12 PNG**, generados en `mcr.microsoft.com/playwright:v1.62.1-noble` e
inspeccionados. Las listas a 375, 390 y 768 px se recapturaron por viewport para evitar que
una captura de página completa sitúe las barras fijas dentro de una composición artificial.
Las baselines obligatorias se versionan aparte en `tests/visual/__screenshots__`.

| Captura                 | Evidencia                                                                                             |
| ----------------------- | ----------------------------------------------------------------------------------------------------- |
| Filtros plegados 390 px | [Navegación compartida, filtros efectivos, limpieza y conteo](images/filtros-plegados-390.png)        |
| Lista 375 px            | [Revisión y seguimiento y dos primeras tarjetas completas](images/lista-375.png)                      |
| Lista 390 px            | [Revisión y seguimiento y dos primeras tarjetas completas](images/lista-390.png)                      |
| Lista 768 px            | [Cinco registros de seguimiento con estados y Anuladas; tabla con scroll local](images/lista-768.png) |
| Lista 1280 px           | [Grupos y controles en escritorio](images/lista-1280.png)                                             |
| Lista 1440 px           | [Lista en escritorio amplio](images/lista-1440.png)                                                   |
| Lista 1920 px           | [Lista en monitor amplio](images/lista-1920.png)                                                      |
| Tablero 390 px          | [Seguimiento en el carril móvil](images/tablero-seguimiento-390.png)                                  |
| Tablero 1280 px         | [Seguimiento en escritorio](images/tablero-seguimiento-1280.png)                                      |
| Filtros 390 px          | [Borrador pendiente de aplicar](images/filtros-pendientes-390.png)                                    |
| Vacío 390 px            | [Sin resultados y limpieza accesible](images/vacio-390.png)                                           |
| Revisión 1280 px        | [Orden completada con revisión registrada](images/revision-registrada-1280.png)                       |

## Limitaciones y cierre

- Este paso presenta seguimiento; no calcula revisiones pendientes. Ese indicador necesita
  datos reales de revisión y revisión de ejecución, además de una regla de producto.
- «Pendientes de iniciar» sigue excluyendo los estados finalizados. El seguimiento respeta
  los filtros y el alcance, sin alterar su semántica.
- El conteo describe la página cargada, no el total de la cuenta. La colección y sus grupos
  tampoco implican que se hayan cargado todas las páginas.
- No hay cambios de contrato, migraciones ni transiciones para resolver la presentación.
  Asignación, ejecución, revisión y descarga conservan sus reglas existentes.
- Limitación preexistente: el detalle de ejecución muestra el UUID del revisor cuando su
  identidad no coincide con la del responsable de la orden; solo resuelve el nombre del
  responsable. Se conserva esa limitación y no se amplió el contrato ni cambió el negocio.
- Las baselines regeneradas requieren la aprobación UX del
  [gate de interfaz](../phase-6/ui-quality.md) antes de integrar. Generar PNG no sustituye
  esa aprobación. Esta tarea no abre PR ni hace merge.
- El gate inicial conserva sus nueve casos intermitentes y su fallo definitivo, aunque la
  repetición aislada y los tres diagnósticos aprobaron. Su estabilidad sigue por resolver;
  no se declara el gate aprobado ni una causa corregida.
- **Entrega:** rama `codex/uxd-17-ordenes`; implementación, pruebas y baselines en
  `b48bc0fe763222445f0bef6e86b748625c719b61`; documentación y evidencia acompañan en un
  segundo commit. `origin` verificado: `https://github.com/ice24vending/ICE24OS.git`.
  No avanzar al siguiente UXD antes de entregar estos resultados.
