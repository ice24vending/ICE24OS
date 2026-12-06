# UXD-20 · Reglas comunes y piloto de navegación

Rama `codex/uxd-20-reglas-comunes`, creada desde `main` actualizado con el remoto (`92af43d`,
UXD-19 #102). Ejecutado por Claude. Plan de referencia: `docs/backlog/uxd-revision-2026-12-03.md`
(secciones 5, 5b, 5d, 5e y 6), que sigue sin commit.

Los cambios locales previos en `apps/private-web/next-env.d.ts` y `apps/private-web/public/sw.js`
(artefactos de `next dev`), `.impeccable/`, el plan y los prompts siguen fuera de los commits.

## Alcance

UXD-20 deja patrones comunes en `@ice24/ui` y los prueba en un piloto real: Máquinas → ficha →
volver. No migra filtros (UXD-21), no reorganiza fichas (UXD-22/23), no integra Avisos ni Archivos
(UXD-24) y no cambia permisos, contratos, API ni base de datos.

## Patrones listos para las siguientes tareas

| Patrón                     | Dónde                                              | Qué hace                                                                                                                                                                                                                                                                                                                                                                                                                       | Lo adopta                |
| -------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------ |
| Fila con destino           | `Table` (`getRowHref`)                             | Toda fila con destino muestra › al final y se resalta igual al pasar el mouse que al enfocar su enlace. El enlace HTML real se conserva (menú contextual, clics modificados, selección de texto; botones, casillas y menús internos no navegan). `getRowHref` puede devolver `undefined`: esa fila no muestra flecha. Sin botón «Ver» por fila de tabla.                                                                       | Todas las tablas ya      |
| Acción «Ver …» en tarjetas | `Table` (`rowLinkLabel`)                           | Opcional. El único enlace de la fila pasa al final: › en la tabla, botón «Ver máquina» cuando la tabla se adapta a tarjetas (móvil o compacta). Nombre accesible «Ver máquina {registro}», mismo `getRowLinkId` para devolver el foco, sin enlaces anidados ni dos paradas al mismo destino. Tarjetas explícitas: `ButtonLink` con `data-row-link` en el pie de `Card`.                                                        | Máquinas (piloto)        |
| Control segmentado         | `SegmentedControl`, `ViewSwitcher`                 | Elección exclusiva con radios nativos y aspecto de segmentos (lenguaje de `NavigationTabs`): fondo elevado y barra inferior en la opción elegida, no sólo color. Flechas con vuelta, Tab sale del grupo, el radio cubre todo el segmento (44 px). `ViewSwitcher` lo usa y conserva su anuncio y la preferencia de vista. Historia «Control segmentado (historial)» con las seis opciones de la ficha.                          | Historial (UXD-22)       |
| Panel lateral              | `Panel` (nuevo, exportado)                         | `mode="consulta"`: no modal en escritorio (≥ 64rem), región con nombre, sin trampa de foco ni fondo inerte; la lista sigue utilizable. Debajo de 64rem se presenta a ancho completo y modal. `mode="tarea"`: siempre modal sobre `Dialog` (`placement="side"`), foco contenido y fondo inerte. Ambos: título, «Cerrar», Escape, `headerActions` («Abrir página»), retorno de foco y `dismissible={false}` durante operaciones. | Avisos/Archivos (UXD-24) |
| Navegación compacta        | `DetailLayout`                                     | Con retorno explícito, las migas se ocultan en móvil (allí se reducían a otro «‹ Máquinas»): queda un solo «Volver a …». En tableta y escritorio se conservan. Historias «Navegación compacta» y «Ficha adaptable».                                                                                                                                                                                                            | Fichas (UXD-22/23)       |
| Retorno con contexto       | `listOrigin`, `listBackHref`, `resolveReturnFocus` | La lista se lleva como `desde` sin `volverA`/`desde` previos (no se acumulan). La ficha sólo vuelve a su propia lista; un origen ausente, externo o de otra pantalla vuelve a ella sin filtros. Al seguir un enlace de fila el shell guarda la posición de lectura; el retorno explícito la restaura antes de enfocar la fila y sólo desplaza si la fila quedó fuera de vista. Si la fila ya no existe, enfoca el título.      | Listas con ficha         |
| Fechas                     | `features/shared/operational-time.ts`              | Un solo helper. Instantes en zona IANA explícita (`dateOnly`, `seconds` para auditoría con `UTC`); sin zona dice «Zona horaria no disponible». `formatCivilDate`: días civiles (instalación) que no se desplazan por zona, aunque lleguen como medianoche UTC. `recordDate` de Máquinas delega en él.                                                                                                                          | Cada módulo en su paso   |

`PageWidth reading` no cambia. La ficha de máquina sigue con su ancho y organización actuales.

## Piloto: Máquinas → ficha → volver

- Tabla, tarjetas compactas y vista Bloques abren la misma ficha con
  `?desde=/machines?{búsqueda, sucursalFiltro, estado, orden, dirección, vista}`. `sucursal`
  (contexto global) no se toca.
- «Volver a Máquinas» y la miga «Máquinas» regresan a esa URL; el retorno recupera filtros,
  orden, vista, posición de lectura y foco en la máquina original.
- Acceso directo o con origen inválido: vuelve a `/machines`. Se conserva la validación de rutas
  internas (`nextPath`) y la entrada antigua `?machineId`.
- En la ficha, la fecha de instalación se muestra como día civil y las fechas de condición en la
  zona de la máquina (sin zona lo dice). La lista conserva su zona de operación: el contrato de
  resumen aún no trae zona (marcado `shortcut:` para UXD-22).

## Pendientes reales

1. **Atrás tras cancelar una edición.** El protector de cambios sin guardar (F6-11) agrega una
   entrada de historial con la misma URL al ensuciar un formulario y no la retira al cancelar. En
   la ficha, después de «Editar → Cancelar», Atrás necesita una pulsación extra antes de volver a
   la lista. No acumula parámetros ni forma bucles; se deja sin cambiar porque es un componente
   común de la garantía de cambios sin guardar. La prueba lo hace explícito.
2. Sucursales usa `?origen=` en lugar de `desde`; se unifica al adoptar el patrón (UXD-22).
3. La zona de las fechas de la lista de Máquinas depende de ampliar `MachineOverview` (UXD-22).

## Resultados

- `pnpm lint`, `pnpm typecheck` y `pnpm test` (205 archivos, 1580 pruebas): verdes.
- `pnpm test:ui:update` en Docker (`playwright:v1.62.1-noble`): 4693 pasan; capturas actualizadas e
  inspeccionadas por muestreo (Máquinas lista/bloques a 360 y 375, Tickets escritorio, ficha de
  Usuarios en celular). Los cambios vienen de la flecha de fila, el segmentado y las migas
  compactas en celular.
- `machine-order-navigation` y `uxd-ia`: ajustadas a la regla de un solo «Volver a …» por debajo
  de 768 px (las migas se ocultan cuando hay retorno explícito); 60/60 en Docker.
- Intermitente heredada: aserciones `locator("main")` / `#main-content` que encuentran dos `<main>`
  durante la transición de ruta (`uxd-ia` administración, `uxd-branches` técnico). Ya falla en
  `main` (UI quality de 92af43d, `uxd-base-common`); sola pasa 6/6. No la introduce UXD-20.
