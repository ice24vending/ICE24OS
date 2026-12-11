# UXD-26 — Pulido y verificación final

Fecha: 10 de diciembre de 2026 (America/Mexico_City).
Rama: `codex/uxd-26-pulido-verificacion-final`, creada desde `origin/main` en `388b6f36` (UXD-27, #115, ya fusionado).
Ejecutor: Claude. Sin PR, push, fusión ni despliegue: el usuario los pide de forma expresa.

Referencia de evaluación: `docs/backlog/uxd-revision-2026-12-03.md` (secciones 1, 2, 5, 5b, 5e y 6). No se modificó; este informe es la evaluación nueva.

## 1. Entregas disponibles en main

| Paso   | PR                    | Estado en `388b6f36` | Evidencia previa           |
| ------ | --------------------- | -------------------- | -------------------------- |
| UXD-20 | #103 (+ #104 pruebas) | Integrado            | `docs/qa/UXD-20/README.md` |
| UXD-21 | #105                  | Integrado            | `docs/qa/UXD-21/README.md` |
| UXD-22 | #107 y #108           | Integrado            | `docs/qa/UXD-22/README.md` |
| UXD-23 | #110 y #111           | Integrado            | `docs/qa/UXD-23/README.md` |
| UXD-24 | #112                  | Integrado            | `docs/qa/UXD-24/README.md` |
| UXD-25 | #113 (+ #114 CI)      | Integrado            | `docs/qa/UXD-25/README.md` |
| UXD-27 | #115                  | Integrado            | `docs/qa/UXD-27/README.md` |

Componentes, refacciones (UXD-27) y frecuencias (UXD-22) están en main, así que la revisión global puede cerrarse. La carga del catálogo real sigue sin fuente (ver §8).

## 2. Correcciones de esta entrega

Todas son de pulido; no cambian reglas de negocio, permisos ni contratos. C10–C12 se agregaron al revisar qué pendientes estaban especificados en el plan original (regla 5.2, hallazgo P2 y decisión 5e.7).

| #   | Defecto encontrado                                                                                                                                                                                                               | Corrección                                                                                                                                                                                                                                                                                                                                                                                               | Archivos                                                                |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| C1  | Vista en bloques de `Table` (pendiente de UXD-22): el reinicio `display: block` pesaba más que la cuadrícula. Las tarjetas quedaban pegadas, sin separación, en Máquinas y Sucursales (móvil/tableta) y en la plantilla de lista | La cuadrícula se declara con la misma especificidad que el reinicio. Se retira el parche local de Tickets (sus capturas no cambian) y Frecuencias conserva sus tarjetas anchas                                                                                                                                                                                                                           | `packages/ui/.../base.css`, `tickets.css`, `equipment.css`              |
| C2  | En bloques, las cifras (`Tickets abiertos`, `Hielo hoy`) se alineaban a la derecha y su etiqueta quedaba lejos                                                                                                                   | En bloques, etiqueta y valor alineados al inicio                                                                                                                                                                                                                                                                                                                                                         | `base.css`                                                              |
| C3  | Teclado en móvil: controles enfocados quedaban bajo la barra inferior o la insignia DEMO (228 casos en el barrido). Chrome no desplaza un control parcialmente visible al enfocarlo, aunque su centro quede tapado               | El shell desplaza lo justo el control con foco de teclado que queda bajo una barra fija. Un primer arreglo con margen extra para la insignia se retiró tras el CI del PR: movía la página durante el clic y rompía la navegación de máquinas a 375 px                                                                                                                                                    | `private-shell.tsx`                                                     |
| C4  | Ejecución guiada: la barra persistente tapaba campos enfocados (WCAG 2.4.11), también en la aplicación sin conexión                                                                                                              | El margen de desplazamiento incluye la barra                                                                                                                                                                                                                                                                                                                                                             | `execution.css`                                                         |
| C5  | Pantallas bajas (1280×800 al 200 % = 640×400, celular horizontal): encabezado fijo + barra inferior + barra de campo dejaban ≈ 60 px para el contenido                                                                           | Con altura < 30rem el encabezado y las barras de campo dejan de ser fijos y quedan al final del formulario. El shell deja de reservar el encabezado con la misma consulta de medios y la vuelve a evaluar al cambiar de tamaño                                                                                                                                                                           | `navigation.css`, `private-shell.tsx`, `execution.css`, `layouts.css`   |
| C6  | Desbordamiento lateral a 360 px en `DetailLayout` y `FieldLayout`: una pista implícita de la cuadrícula crecía hasta la tarjeta más ancha. La ficha de máquina ya lo corregía localmente                                         | `.ids-layout`, `.ids-detail-layout__main` y la barra de campo usan una sola columna `minmax(0, 1fr)`; el resumen del detalle usa `min(100%, 14rem)`                                                                                                                                                                                                                                                      | `layouts.css`                                                           |
| C7  | Catálogo: «Buscar componente» era un `<input>` sin el campo del sistema (etiqueta desalineada, sin espera breve) y cada fila repetía «Ver + nombre completo» en un botón de dos líneas                                           | `FilterTextField` común con espera breve. El botón dice «Ver» y conserva el nombre completo para el lector de pantalla                                                                                                                                                                                                                                                                                   | `catalog-panel.tsx`                                                     |
| C8  | Detalle de la orden › Seguimiento mostraba `03/11/26, 10:00 a.m.` junto a fechas `10 nov 2026, 12:00`                                                                                                                            | Usa `formatOperationalDate`, como el resto de las fechas operativas                                                                                                                                                                                                                                                                                                                                      | `work-orders-screen.tsx`                                                |
| C9  | Alerta crítica: cuatro estilos de acción en la misma fila (hallazgo P2 original); «Ver tickets» era un enlace subrayado                                                                                                          | La acción de destino usa el mismo botón terciario que «Ver detalle»                                                                                                                                                                                                                                                                                                                                      | `packages/ui/.../critical-alert.tsx`                                    |
| C10 | Regla 5.2 (pendiente al revisar): el rótulo de sección del shell («Operación», «Administración») aparecía encima de las migas de pan                                                                                             | El rótulo sólo se muestra si no hay migas, del shell o declaradas por la página. La prueba de marco UXD-14 mide el elemento visible                                                                                                                                                                                                                                                                      | `private-shell.tsx`, `navigation.css`, `uxd-visual-adjustments.spec.ts` |
| C11 | Hallazgo P2: folios en letra monoespaciada, leídos como código. En la lista de Máquinas (1280 y 1440 px) el folio ya se montaba sobre la columna Nombre en main                                                                  | Columnas de folio y código con la letra de lectura, el mismo tamaño y peso que antes y cifras tabulares. En la tabla de Máquinas la columna del folio crece (10 → 11,5 %, cedido por «Tickets abiertos») y el folio se parte después de un guion; la prueba UXD-03 B ahora comprueba que no se salga de su celda. Los identificadores técnicos (hash, referencias, auditoría) conservan la monoespaciada | `base.css`, `table.tsx`, `machines.css`, `uxd-machines.spec.ts`         |
| C12 | Decisión 5e.7: el KPI «Mantenimientos» del Resumen contaba «próximos» con una ventana fija de 7 días                                                                                                                             | Cuenta las próximas según la anticipación configurada de cada actividad, el mismo conjunto que «Próximas» y las cifras por máquina; periodo «Según su aviso». La gráfica de calendario conserva sus 7 días y dice «programados»                                                                                                                                                                          | `load-operational-summary.ts`, `summary-screen.tsx`, pruebas            |

Consumidores revisados de los componentes compartidos: vista en bloques de `Table` (Sucursales, Máquinas, Tickets, Frecuencias de máquina, plantilla de lista y su historia); `DetailLayout` (máquina, sucursal, auditoría, perfil, suscripción, plantillas); `FieldLayout` (plantilla de campo y `mobile-operational-layout`); `CriticalAlert` (Resumen, Avisos y sus historias). Las variantes que ya cabían no cambian: `min(100%, 14rem)` es 14rem cuando hay espacio.

## 3. Barrido nuevo: anchos que la galería no captura y barras fijas en el viewport real

`tests/e2e/accessibility/uxd-final-review.spec.ts` recorre las 82 rutas de producto y demo de `ux-review.routes.ts` (primer estado cargado de cada una) a:

- **360×740** (móvil estrecho),
- **640×400** (1280×800 al 200 % de zoom del navegador),
- **1920×1080** (escritorio amplio).

Comprueba que la página no se desplaza a los lados (y nombra el elemento causante) y, a 360 y 640, enfoca **cada control** de `#main-content` en el viewport real y verifica con `elementFromPoint` que su centro no queda bajo una barra fija. Esto es lo que una captura `fullPage` no puede demostrar. Se omiten las regiones más altas que media pantalla (sus controles internos sí se prueban) y la insignia del demo, que no existe en producción (sus casos se corrigieron en C3).

| Corrida (local, Windows, `next dev` demo) | Resultado             |
| ----------------------------------------- | --------------------- |
| Antes de corregir                         | 79 fallos de 246      |
| Tras C1–C4                                | 11 fallos             |
| Tras C5–C6                                | **246/246 aprobadas** |

La insignia DEMO es un elemento sólo de demostración: el barrido ignora los controles que quedan bajo ella (por ejemplo, «Volver a mi perfil» a 640×400). No ocurre en producción.

## 4. Matriz de pantallas, roles y anchos

Anchos: 360 (barrido), 375/768/1280/1440 (galería visual y axe), 1600/1920 (marco UXD-14/19 y barrido), 640 = 200 %.

| Área                                                        | Personas demo en la galería y en las pruebas del paso | 360 | 375 | 640 | 768 | 1280 | 1440 | 1920 | Teclado/foco | Axe |
| ----------------------------------------------------------- | ----------------------------------------------------- | --- | --- | --- | --- | ---- | ---- | ---- | ------------ | --- |
| Resumen                                                     | Dueño, Administrador de sucursal, Solo lectura        | ✓   | ✓   | ✓   | ✓   | ✓    | ✓    | ✓    | ✓            | ✓   |
| Sucursales y detalle                                        | Dueño, Administrador de sucursal                      | ✓   | ✓   | ✓   | ✓   | ✓    | ✓    | ✓    | ✓            | ✓   |
| Máquinas y ficha (5 pestañas)                               | Dueño, Técnico, Solo lectura                          | ✓   | ✓   | ✓   | ✓   | ✓    | ✓    | ✓    | ✓            | ✓   |
| Mantenimiento: calendario, lista, tickets, órdenes, tablero | Dueño, Técnico, Solo lectura                          | ✓   | ✓   | ✓   | ✓   | ✓    | ✓    | ✓    | ✓            | ✓   |
| Reportar falla, ticket, orden                               | Dueño, Técnico                                        | ✓   | ✓   | ✓   | ✓   | ✓    | ✓    | ✓    | ✓            | ✓   |
| Ejecución guiada y sin conexión                             | Técnico                                               | ✓   | ✓   | ✓   | ✓   | ✓    | ✓    | ✓    | ✓            | ✓   |
| Avisos (panel y página)                                     | Dueño, Solo lectura                                   | ✓   | ✓   | ✓   | ✓   | ✓    | ✓    | ✓    | ✓            | ✓   |
| Auditoría y detalle                                         | Dueño, sin permiso                                    | ✓   | ✓   | ✓   | ✓   | ✓    | ✓    | ✓    | ✓            | ✓   |
| Archivos privados                                           | Dueño, Administrador de sucursal, Solo lectura        | ✓   | ✓   | ✓   | ✓   | ✓    | ✓    | ✓    | ✓            | ✓   |
| Configuración, componentes y refacciones                    | Dueño, Solo lectura, Operador ICE24 (MFA)             | ✓   | ✓   | ✓   | ✓   | ✓    | ✓    | ✓    | ✓            | ✓   |
| Perfil, MFA, Suscripción                                    | Dueño, cuenta en modo lectura                         | ✓   | ✓   | ✓   | ✓   | ✓    | ✓    | ✓    | ✓            | ✓   |
| Administración ICE24                                        | Operador ICE24                                        | ✓   | ✓   | ✓   | ✓   | ✓    | ✓    | ✓    | ✓            | ✓   |

✓ = cubierto por automatización en demo (galería/axe de `ux-review.routes.ts`, especificaciones por paso y el barrido de §3). No es una prueba física.

## 5. Recorridos completos

| Recorrido                                                               | Dónde se comprueba                                                                                           | Resultado |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | --------- |
| Resumen → máquina → cifra exacta → lista filtrada → volver              | `uxd-machine-attention.spec.ts` (+ comprobación manual en vivo: Resumen 1 = ficha 1 = lista 1 para MTY-0001) | Aprobado  |
| Resumen → alerta → «Marcar enterado» / «Atender» → volver               | `uxd-reliable-notifications.spec.ts`, `uxd-summary.spec.ts`                                                  | Aprobado  |
| Sucursal → máquina → volver (dos niveles, con filtros)                  | `uxd-machine-attention.spec.ts`, `uxd-branches.spec.ts`                                                      | Aprobado  |
| Máquinas filtradas → ficha → volver con filtros, vista, foco y posición | `uxd-machines.spec.ts`, `uxd-unified-filters.spec.ts`                                                        | Aprobado  |
| Ticket → orden → ejecución → revisión → volver                          | `uxd-maintenance-details.spec.ts`, `uxd-guided-execution.spec.ts`, `work-order-flow.ts`                      | Aprobado  |
| Aviso → origen (panel en escritorio, página en móvil)                   | `uxd-notifications.spec.ts`                                                                                  | Aprobado  |
| Auditoría → cambios registrados → identificadores → correlación         | `audit.spec.ts`                                                                                              | Aprobado  |
| Archivo → subir → detalle → consultar estado                            | `uxd-files-panels.spec.ts`                                                                                   | Aprobado  |
| Componente/refacción → compatibilidad por modelo → máquina              | `catalog.spec.ts`                                                                                            | Aprobado  |
| Borradores, sin conexión, conflictos y reintentos                       | `maintenance-offline/*`, `offline-field.spec.ts`, `reliable-*.spec.ts`                                       | Aprobado  |

Resultados de la última ejecución: ver §7.

## 6. Acuerdos (5b y 5e) verificados

| Acuerdo                                                                                                     | Verificación                                                                                                                             |
| ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Urgentes y Próximas separados, una fila por máquina, causas                                                 | Resumen: 2 urgentes, 6 próximas; MTY-0001 aparece una sola vez con sus tres causas                                                       |
| Próximas según anticipación configurada                                                                     | Ficha «Próximas a vencer · Según su aviso»; sin ventana fija                                                                             |
| Cifras y destinos equivalentes                                                                              | Comprobado en vivo: Resumen, ficha y lista filtrada coinciden                                                                            |
| Editor atómico y acciones delicadas aparte                                                                  | Ficha: un «Editar» para datos generales; «Retiro definitivo» y «Transferencia» en «Acciones delicadas»                                   |
| Tablero por estados reales, verde sólo satisfactorio, anuladas aparte                                       | Tablero: Pendientes de iniciar, En atención, Con seguimiento, Correcciones registradas, Cierre conforme (único verde), Anuladas plegadas |
| Cuatro apartados guiados sin premarcados                                                                    | `uxd25-guided-execution`: todas las opciones vacías al abrir                                                                             |
| Catálogo ICE24 frente a propio, íconos con genérico, número de parte y proveedor opcionales, datos antiguos | `catalog.spec.ts`, `catalogo-componentes` (oficial, refacciones, alta); demo rotulado como ficticio, sin datos reales inventados         |
| Avisos: panel en escritorio, página propia en móvil                                                         | `uxd-notifications.spec.ts`                                                                                                              |
| Archivos: lista primero, paneles de carga y detalle                                                         | `uxd-files-panels.spec.ts`                                                                                                               |

## 7. Pruebas ejecutadas

Commits propios: `481f105a` (código y barrido), `0e2cbe0d` (112 capturas), `f86f336f` (47 capturas forzadas: alerta crítica y capturas embebidas de UXD-14/UXD-20), más el de este informe.

| Control                                                                           | Entorno                                        | Resultado                                                                                                                                                                                                                               |
| --------------------------------------------------------------------------------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check` (formato, lint, tipos, límites, contraste, unitarias)                | Local                                          | **Aprobado**, código 0: 224 archivos, 1 754 pruebas                                                                                                                                                                                     |
| `pnpm --filter @ice24/private-web build`                                          | Local                                          | **Aprobado**                                                                                                                                                                                                                            |
| Storybook                                                                         | Contenedor (lo compila `container.sh`) y local | **Aprobado**                                                                                                                                                                                                                            |
| Barrido UXD-26 (246 casos)                                                        | Local, `next dev` demo                         | **246/246** (antes de corregir: 79 fallos)                                                                                                                                                                                              |
| Regresión visual completa (`--project=visual`, 2 448)                             | Contenedor oficial `playwright:v1.62.1-noble`  | **2 448 aprobadas** con `-u`; 120 capturas cambiaron, se inspeccionaron y 8 de Tickets se revirtieron al corregir el parche (vuelven a coincidir con main: 52/52)                                                                       |
| Capturas aisladas de Máquinas                                                     | Contenedor                                     | **48/48** contra las capturas nuevas. La captura de main tenía datos anteriores a UXD-22 que pasaban por debajo de la tolerancia del 0,1 %; el cambio de separación superó el umbral y la captura muestra hoy los datos reales del demo |
| 14 especificaciones de accesibilidad y recorridos afectados (incluido el barrido) | Contenedor                                     | **548 aprobadas**; 6 fallos sólo de capturas embebidas (UXD-14 y UXD-20, mismo cambio de bloques), regeneradas después: **170/170**                                                                                                     |
| Capturas forzadas de alerta crítica (Resumen, UXD-14)                             | Contenedor                                     | **110/110**; diferencia limitada a la zona de «Ver tickets»                                                                                                                                                                             |
| Las mismas especificaciones en Windows con `next dev`                             | Local                                          | No concluyente: 17 fallos por la intermitencia heredada de dos `<main>` durante la transición de ruta y por capturas con otra tipografía. En el contenedor pasan; no cuentan como aprobado ni como fallo propio                         |
| Suite UI completa (5 088 pruebas)                                                 | —                                              | **No ejecutada completa en local** (≈ 2 h con 3 workers): se ejecutaron el proyecto visual completo y las especificaciones afectadas. La ejecución completa queda para el CI del PR                                                     |
| CI remoto                                                                         | —                                              | **No ejecutado**: no hay push ni PR                                                                                                                                                                                                     |

Segunda ronda (C10–C12), contenedor oficial: regeneración visual completa más 11 especificaciones de accesibilidad y mantenimiento, **2 977 aprobadas**. Los 2 fallos eran la medición del marco de UXD-14 a 360 px, donde la ficha ya no tiene rótulo ni migas; la prueba toma el título como borde y pasó **121/121**. Cambiaron 1 330 capturas: el rótulo de sección sale de los detalles y los folios cambian de letra en las listas. Se revisaron muestras de ficha de máquina, lista de Máquinas y detalle de orden en móvil.

Tercera ronda, tras el CI del PR #116 (2 especificaciones fallaron: navegación de máquinas a 375 px y Transferencias a 768 px): se retiró el margen de la insignia DEMO (C3) y los folios conservan su tamaño (C11). Contenedor oficial: regeneración visual y especificaciones afectadas, **2 894 aprobadas**; los 2 fallos del barrido (área de texto del ticket bajo la barra inferior) llevaron al arreglo final de C3. Después: barrido, navegación de máquinas, teclado y UXD-19, **273/273**. Al revisar muestras apareció el folio montado sobre «Nombre» en Máquinas (C11); con el ajuste, la regeneración visual completa y las especificaciones afectadas dieron **2 896 aprobadas** y UXD-03 **30/30**.

Capturas con desbordamiento lateral en main que ahora caben en 375 px: `base-comun-detalle` (409 px), `base-comun-documentacion` (409), `plantilla-detalle` (409), `plantilla-campo` (378, y 477 sin conexión) y la matriz de pantalla de campo (título y progreso salían de la tarjeta).

## 8. Nueva evaluación (misma escala)

Misma escala que la revisión del 03/12: diez heurísticas de 0 a 4 (total 40) y nota por pantalla de 0 a 10. Evaluador: Claude, sobre capturas aprobadas de main, las capturas nuevas de esta rama y el demo en vivo. Es una evaluación de experto, no una prueba con usuarios.

| #   | Heurística                   | 03/12  | 10/12  | Motivo                                                                                                                                                                                                                                                        |
| --- | ---------------------------- | ------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Visibilidad del estado       | 2      | 3      | Fichas de filtro quitables, resultados junto a la fila (Archivos), «Según su aviso» en la ficha y en el KPI del Resumen (C12), que ahora coincide con «Próximas». Resta: conteos del tablero limitados a la página cargada                                    |
| 2   | Lenguaje del usuario         | 2      | 3      | UUID y hash plegados, «Ciudad de México», «aplicación autenticadora», Pasos, folios en letra de lectura (C11). Resta «órdenes cargadas en esta página»                                                                                                        |
| 3   | Control y libertad           | 3      | 3      | «Volver» con contexto en todos los detalles y quitar un filtro. Resta Atrás tras «Editar → Cancelar» (pendiente de UXD-20)                                                                                                                                    |
| 4   | Consistencia                 | 1      | 3      | Un patrón de filtros, selector segmentado, entrada a detalle por fila o botón «Ver …», fechas unificadas (C8), alerta con tres pesos (C9), sin rótulo sobre las migas (C10). Restan Catálogo y Archivos con un botón por fila (abren un panel, no una página) |
| 5   | Prevención de errores        | 3      | 3      | Editor atómico con borrador conservado, confirmaciones y opciones sin premarcar                                                                                                                                                                               |
| 6   | Reconocer antes que recordar | 2      | 3      | Fechas rotuladas, Vista rápida enlazada, causas visibles en Urgentes/Próximas, íconos y descripción en componentes                                                                                                                                            |
| 7   | Flexibilidad y eficiencia    | 2      | 3      | Fila completa clicable, URL compartible, flechas en el selector, panel de avisos con la lista utilizable                                                                                                                                                      |
| 8   | Diseño minimalista           | 2      | 2      | Ficha y Auditoría más limpias y una línea menos sobre el título (C10), pero el Resumen sigue con siete bloques (≈ 3 000 px a 1440) y los detalles conservan migas + «Volver» + pestañas                                                                       |
| 9   | Recuperación de errores      | 2      | 3      | «No disponible en la demostración», mensajes junto a su origen, borradores y reintentos conservados                                                                                                                                                           |
| 10  | Ayuda                        | 3      | 3      | Ayuda en contexto; algunos textos de apoyo sobran (tablero a 1920 pide desplazarse aunque todo cabe)                                                                                                                                                          |
|     | **Total**                    | **22** | **29** | De «aceptable» a «bueno»                                                                                                                                                                                                                                      |

| Pantalla                         | 03/12 | 10/12 | Motivo                                                                                                                        |
| -------------------------------- | ----- | ----- | ----------------------------------------------------------------------------------------------------------------------------- |
| Resumen                          | 6     | 8     | Urgentes/Próximas con causas y «Ver máquina»; Vista rápida enlazada; KPI con la misma regla que «Próximas» (C12). Sigue largo |
| Sucursales (bloques)             | 5     | 8     | Tarjeta con «Ver sucursal», selector segmentado; separación de tarjetas corregida (C1)                                        |
| Detalle de sucursal              | 6     | 8     | Tabla de máquinas enlazada y regreso en dos niveles                                                                           |
| Máquinas                         | 6     | 8     | Fila con ›, tarjetas con «Ver máquina», regreso con filtros; cifras alineadas (C2)                                            |
| Ficha de máquina                 | 5     | 8     | Cifras por máquina, condición rotulada, un «Editar», acciones delicadas aparte                                                |
| Mantenimiento › Calendario       | 6     | 7     | Filtros al instante; mucha información en móvil                                                                               |
| Mantenimiento › Órdenes/tablero  | 5     | 7     | Estados reales y verde sólo conforme; textos de alcance largos y espacio sobrante a 1920                                      |
| Reportar una falla               | 5     | 7     | Selector buscable único y secciones                                                                                           |
| Detalle del ticket               | 6     | 7     | Folio, regreso contextual y navegación coherente                                                                              |
| Detalle de la orden              | 4     | 8     | «Volver a órdenes», folio, ticket de origen como botón; fechas unificadas (C8) y sin rótulo sobre las migas (C10)             |
| Ejecutar orden (técnico, móvil)  | 4     | 7     | Cuatro apartados guiados, barra persistente que ya no tapa el foco (C4/C5). Sin prueba con guantes                            |
| Plantilla de campo               | 7     | 7     | Referencia; ya no desborda a 360 (C6)                                                                                         |
| Avisos                           | 5     | 8     | Filtros segmentados con número, panel con «Abrir página»                                                                      |
| Detalle del aviso                | 6     | 7     | Página propia en móvil                                                                                                        |
| Componentes y frecuencias        | 6     | 7     | Catálogo con procedencia, íconos y descripción; búsqueda del sistema (C7). Catálogo real sin cargar                           |
| Auditoría                        | 4     | 7     | Filtros comunes y fechas legibles                                                                                             |
| Detalle de auditoría             | 4     | 8     | Qué/quién/cuándo arriba, «Cambios registrados» con peso, identificadores plegados                                             |
| Archivos privados                | 4     | 7     | Lista primero, paneles de carga y detalle, estado junto a la fila                                                             |
| Verificación en dos pasos (demo) | 3     | 7     | Mensaje honesto en demo y lenguaje claro; producción no comprobada                                                            |

## 9. Pendientes reales

Resueltos en esta entrega por estar especificados en el plan: rótulo de sección sobre las migas (C10), folios monoespaciados (C11) y ventana fija de 7 días en el KPI (C12). Lo que sigue no estaba especificado o requiere recursos externos:

1. **Atrás tras «Editar → Cancelar»** necesita una pulsación extra (UXD-20, componente común de cambios sin guardar).
2. **Tablero a 1920**: columnas de ancho fijo dejan espacio sobrante y el texto «Explora las columnas con el desplazamiento horizontal» aparece aunque todo cabe.
3. **Catálogo real** de ICE24 y de cada Dueño: sin fuente identificada. El demo es ficticio y está rotulado (UXD-27).
4. **Validación física**: teléfono real, luz de campo y guantes; lector de pantalla real en TalkBack y en las pantallas de UXD-20 a 27 (sólo NVDA en SR-01/03/05/07 de fases anteriores).
5. **MFA en producción**: implementada y probada con Supabase local (F3); no comprobada en producción.
6. **CI completo remoto y aprobación UX humana de baselines** antes de integrar.

## 10. Qué se comprobó y dónde

| Ámbito                         | Qué                                                                                          |
| ------------------------------ | -------------------------------------------------------------------------------------------- |
| Demo en vivo (local)           | Recorridos y cifras de §5–§6; barrido de §3                                                  |
| Automatización (contenedor CI) | Capturas visuales regeneradas e inspeccionadas; ver §7                                       |
| Entorno local                  | Pruebas unitarias y `pnpm check`; ver §7                                                     |
| Producción                     | Nada. No se accedió                                                                          |
| Teléfono real / guantes        | Nada. Pendiente (§9.7)                                                                       |
| Lector de pantalla real        | Nada en esta entrega. Las pruebas automatizadas de nombres, anuncios y foco no lo sustituyen |

## 11. Conservación

No se incluyen en commits `apps/private-web/next-env.d.ts`, `apps/private-web/public/sw.js`, `.impeccable/`, `docs/backlog/uxd-revision-2026-12-03.md` ni `docs/backlog/uxd-prompts/`. Siguen en el árbol de trabajo tal como estaban.
