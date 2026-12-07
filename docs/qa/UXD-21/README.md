# UXD-21 · Filtros unificados

Entrega limitada a UXD-21, en `codex/uxd-21-filtros-unificados`, desde `origin/main`
(`144646b`, UXD-20 integrado). UXD-22 y los pasos siguientes quedan fuera de esta tanda.

## Resultado

Los selectores aplican al cambiar y la búsqueda espera 300 ms o se confirma con Enter.
Las fichas permiten quitar un filtro o limpiar todos; siguen visibles con el panel plegado
en celular. La navegación conserva presentación, orden y contexto, y reinicia la paginación
al cambiar filtros. Las consultas anteriores se cancelan o quedan descartadas por la navegación.

Los controles conservan el foco durante la consulta. Quitar una ficha lleva el foco a la
siguiente ficha o a un control visible del panel. Limpiar cancela búsquedas aún no enviadas.

## Inventario

| Superficie                              | Comportamiento                                                                                                                                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Máquinas                                | Búsqueda con espera, sucursal y estado inmediatos, fichas y limpieza. Conserva `sucursal` global, orden y vista. Mantiene el aviso del límite de 200 equipos.                         |
| Sucursales                              | Búsqueda con espera y estado inmediato; fichas y limpieza sin perder orden/vista.                                                                                                     |
| Calendario y Lista                      | Estado, máquina, sucursal, responsable y período inmediatos. El rango personalizado sólo consulta con ambas fechas válidas. Respeta máquina/sucursal fijadas por contexto.            |
| Órdenes                                 | Filtros inmediatos y limpieza conservando el alcance y la presentación. «Vista» se llama «Alcance de órdenes».                                                                        |
| Auditoría                               | Selectores comunes con sus grupos originales, texto con espera/Enter, validación de UUID y fechas, consultas cancelables. Limpiar conserva el ámbito global o de cuenta.              |
| Trabajos                                | Estado, tipo y proceso inmediatos; fichas, limpieza, consultas cancelables y paginación desde el inicio.                                                                              |
| Tickets                                 | Selectores inmediatos, fechas válidas, fichas y limpieza. Los indicadores tienen borde, flecha y selección explícita; conservan sus totales autorizados.                              |
| Plantilla de lista                      | Adopta búsqueda con espera, fichas y limpieza; reinicia página.                                                                                                                       |
| Avisos                                  | Ya tiene un filtro rápido exclusivo, aplicación inmediata, estado seleccionado, «Todas» para limpiar y protección contra respuestas tardías. Se conserva este selector de navegación. |
| Usuarios, ICE24, Archivos y formularios | Sin filtros de colección adicionales que migrar. Los selectores para capturar datos no se convierten en filtros.                                                                      |

Tickets y Auditoría conservan los intervalos abiertos que permiten sus contratos. Una fecha
nativa incompleta o un intervalo invertido no dispara una consulta. Calendario exige las dos
fechas para su período personalizado.

## Validación

- `pnpm test`: 208 archivos, 1623 pruebas aprobadas. Se ejecuta fuera del sandbox porque las
  pruebas de escáner y almacenamiento requieren sockets locales.
- `pnpm typecheck`: 23 tareas aprobadas. `typecheck:review` aprobado.
- ESLint, límites entre paquetes, contratos de infraestructura/identidad, catálogo y 88 pares
  de contraste: aprobados.
- Formato de todos los archivos de la entrega y `git diff --check`: aprobados. La revisión
  global de formato encuentra dos archivos previos de `.impeccable/`, fuera de esta entrega.
- Navegador: **998 casos enfocados aprobados** en el contenedor oficial
  `mcr.microsoft.com/playwright:v1.62.1-noble`: 167 recorridos, una ejecución de 819 casos
  y 12 matrices de componentes. Incluyen las referencias visuales actualizadas y revisadas.
- Después de ampliar los campos de Tickets, sus **117 casos se repitieron y aprobaron**.
  Son parte de los 998 anteriores y no aumentan el conteo de casos únicos.

La matriz específica `uxd-unified-filters.spec.ts` recorre 360, 768, 1280 y 1920 px, con
filtros plegados, foco, retorno desde ficha y conservación del contexto. Sus capturas se
adjuntan al informe Playwright.

### Alcance de navegador seleccionado

La selección local completada suma **998 casos** tras compilar el Storybook actualizado:
171 recorridos, 339 comprobaciones axe de estados de pantallas, 472 comparaciones visuales
y 16 comprobaciones axe de stories. Los cuatro recorridos con captura de Máquinas que
fallaron inicialmente por el cambio del panel aprobaron dentro de la ejecución de 819.
Cada caso se cuenta una sola vez; este resultado no representa la matriz global del producto.

- **119 recorridos de accesibilidad**: `uxd-unified-filters.spec.ts`, `audit.spec.ts`,
  `uxd-machines.spec.ts`, `uxd-branches.spec.ts`, `uxd-base-common.spec.ts`,
  `uxd-tickets.spec.ts` y `uxd-ia.spec.ts`, con grep
  `UXD-21|Auditoría|UXD-03|UXD-20|UXD-02|UXD-00|UXD-07|trabajos`.
- **50 recorridos de mantenimiento**: `reliable-maintenance.spec.ts`,
  `reliable-work-orders.spec.ts`, `machine-order-navigation.spec.ts` y `scheduling.spec.ts`.
- **2 recorridos adicionales**: `keyboard.spec.ts` con grep `audit filters`, y
  `uxd-integral-adjustments.spec.ts` con grep `N7: Auditoría`.
- **113 estados de pantallas**: Máquinas, Sucursales y sus bloques, Calendario, Lista,
  actividades vencidas desde Resumen, Órdenes, Tickets, Auditoría, Trabajos, plantilla de
  lista, ejemplos de lista/bloques de la base común y las tres variantes de Avisos. Se
  incluyen todos sus estados declarados: carga, error, sin conexión, vacío, lectura y
  permisos cuando corresponden. `screens.spec.ts` los recorre a tres anchos (339 casos);
  `screens.visual.ts` los compara a cuatro (452 casos).
- **20 comparaciones visuales de patrones**: cuatro anchos de Campos de formulario,
  Lista con estados y las matrices de Campos, Búsqueda con pausa y Lista.
- **16 stories con axe**: `stories.spec.ts` con grep
  `Base/(?:Campos de formulario|Búsqueda con pausa)|Layouts/Lista`. Incluye Select
  agrupado y los paneles de filtros con fichas.

Grep exacto compartido por `screens.spec.ts` y `screens.visual.ts`:

```text
(?:Móvil 375|Tableta 768|Escritorio 1280|Escritorio 1440) (?:Máquinas|Sucursales(?: · Bloques)?|UI-MNT-01 · Calendario de mantenimiento|UI-MNT-02 · Actividades programadas|Actividades vencidas desde Resumen|UI-WO-01 · Órdenes de trabajo|Tickets de mantenimiento|Auditoría|Centro de trabajos|Plantilla · Lista|Base común · (?:Lista|Bloques)|Centro de avisos|Avisos · (?:críticas sin enterado|detalle elegido)|Componentes · Campos de formulario|Patrón · Lista con estados|Matriz · (?:Campos de formulario [(]Base[)]|Búsqueda con pausa [(]Base[)]|Lista [(]Layouts[)])) · [^·]+$
```

Los anchos de la matriz visual son 375, 768, 1280 y 1440 px; axe de pantallas omite 768.
Los recorridos UXD-21 comprueban 360, 768, 1280 y 1920 px para Máquinas, Tickets,
Auditoría y Órdenes. La revisión manual complementaria cubre celular y escritorio en
Sucursales, Calendario/Lista, Trabajos y plantilla, y los cuatro anchos en stories de filtros.
Incluye campos plegados, fichas activas, eliminación/limpieza, texto largo y ausencia de
desborde lateral. Las capturas y sus metadatos están en [img](./img/).

Las 12 matrices se ejecutaron por separado porque el escape de paréntesis de PowerShell
excluyó esos títulos de la primera selección. La expresión anterior usa clases de caracteres
para evitar ese problema. Se agregan cuatro referencias para Búsqueda con pausa; las
referencias restantes cambian únicamente en las familias de pantallas afectadas por el
panel compartido y la presentación de Tickets. No se cambian tolerancias para aprobarlas.

Una ejecución global inicial se interrumpió deliberadamente tras 647 casos aprobados;
seis fallos detectaron una espera insuficiente del test de Órdenes al limpiar filtros. Se
corrigió la espera por la URL y los seis casos aprobaron en la selección enfocada. Esa
ejecución global quedó incompleta y no se reporta como aprobada.

La política [UI quality](../phase-6/ui-quality.md) permite ejecución local parcial y
mantiene el gate completo de CI obligatorio antes de integrar. Esta selección no modifica
el workflow, las tolerancias ni la cobertura exigida a CI. La revisión de UX en PR también
queda pendiente hasta abrir la entrega.

### Ajuste de contexto visible en Auditoría

El ámbito y la zona horaria permanecen fuera de los campos plegables, junto al aviso
de filtros en borrador. Los campos Desde/Hasta conservan su referencia accesible a
`audit-zone`. Las 10 pruebas de `viewer.test.tsx` pasan, incluidas cuenta/global con el
panel plegado; formato de los dos archivos de Auditoría aprobado.

### Hallazgos de revisión visual resueltos

- Un solo marco para el panel de filtros de mantenimiento, sin superficie duplicada.
- En Tickets se elimina la ayuda de fecha fija que contradecía el formato del navegador.
- En Auditoría el ámbito y la zona horaria siguen visibles con los filtros plegados.
- Se amplía el espacio de los campos de Tickets para mostrar completa la opción
  «Todas las prioridades» junto a la flecha del selector. Verificado a 768, 1280 y 1440 px:
  tableta usa dos columnas y una fila adicional para conservar la legibilidad. Se adjuntan
  la [captura final de 1440 px](./img/uxd21-tickets-filtros-ancho--1440.png) y su
  [registro de revisión](./img/uxd21-tickets-width-review.json).

## Seguimiento de CI del PR #105

La primera ejecución completa detectó dos omisiones de la selección local:

- Cuatro casos de integración todavía intentaban pulsar «Aplicar filtros». Se actualizan
  `audit.test.ts`, `jobs.test.ts` y `ui-services.test.ts` para cambiar filtros, confirmar texto
  con Enter cuando corresponde y esperar la URL o los resultados de la consulta. Se conservan
  las comprobaciones de aislamiento, errores, reintentos y sesión/contexto vencidos.
- Faltaban 49 referencias visuales: 25 capturas del marco UXD-14 (Sucursales, Máquinas,
  Auditoría, Trabajos y Mantenimiento, en cinco anchos) y 24 capturas de seis variantes
  (descarga de ruta, órdenes filtradas, seguimiento en lista/tablero, retorno a lista y matriz
  de actividades programadas, en cuatro anchos). La comparación conserva datos y acciones;
  los cambios corresponden al panel, sus fichas y los selectores ya adoptados.

Las 49 referencias se regeneraron en el contenedor oficial y sus 49 casos aprobaron.
Los tres archivos de integración aprobaron sus 30 pruebas con Chromium y PostgreSQL.
La comprobación de tipos de revisión también aprobó.
No se modifican tolerancias, reintentos, comprobaciones de accesibilidad ni workflows.
El bloque UI 1/4 de la primera ejecución terminó con sus 1180 casos aprobados. Los resultados
de la nueva ejecución completa se consultan en el [PR #105](https://github.com/ice24vending/ICE24OS/pull/105).

La segunda ejecución de integración aprobó 248 de 249 casos y detectó una carrera del
test de Auditoría al volver del detalle: el primer selector cambiaba antes de hidratarse la
lista. Se reprodujo la misma pérdida de `operation` con CPU limitada a 6×. Esperar el
`main` visible de «Auditoría» con `data-page-ready=true` conservó las cuatro ediciones
consecutivas y aprobó los 11 casos del archivo bajo esa misma limitación. La instrumentación
de CPU se usa sólo para el diagnóstico; no se incorpora al test ni se alteran tiempos límite.

La misma condición se comprobó en la entrada a Trabajos: sin esperar hidratación se reprodujo
la URL sin el estado seleccionado. Las entradas y retornos de Auditoría/Trabajos en los tres
archivos de integración esperan ahora la lista visible e hidratada antes de filtrar, navegar
por filas o medir accesibilidad. Los 30 casos aprobaron con las entradas afectadas probadas
bajo CPU 6×; los selectores de captura de Archivos y las aserciones de resultados se conservan.

La captura móvil de retorno a la lista también exponía una carrera de preparación: el
`ResizeObserver` y los dos frames de restauración podían desplazar la página después de
normalizarla para la captura. Se reprodujo en cuatro de cinco intentos móviles. El helper
espera esos frames, toma el control mediante un evento real de rueda y comprueba scroll cero
antes de capturar. La única referencia que cambia es la móvil; el PNG regenerado localmente
coincide por SHA-256 con la imagen de CI tomada en scroll cero. Datos, foco de retorno y
comprobaciones permanecen; no se modifica el código de la aplicación.
La comparación posterior, sin actualizar referencias, aprobó 40 de 40 casos: diez repeticiones
por cada uno de los cuatro anchos, sin reintentos fallidos.

## Estado del espacio de trabajo

Se conservan fuera de esta entrega los cambios locales previos de `next-env.d.ts`, `public/sw.js`,
`.impeccable/`, el plan y sus prompts. La entrega de la rama indicada comprende únicamente
UXD-21; su integración en main requiere CI completo y revisión. La siguiente tarea es UXD-22.
