# UXD-15 · Marco común y navegación accesible

Rama `codex/uxd-15-marco-comun`, desde `main` en `9f62154` (incluye UXD-16, #98). Diagnóstico de
referencia: `docs/qa/revision-jefes-2026-12/README.md` en `76dc126` (solo lectura). Notas 4 y 5,
hallazgos N5 y N11 y el patrón de filtros de la nota 7.

Verificado con el demo Dueño (Hielo Polar del Norte / Laura Méndez) y el reloj fijo de la suite
(`2026-10-20T16:00:00Z`, `America/Mexico_City`).

## Decisiones

1. **Las pestañas de sección van arriba del título.** `PageHeader` recibe `navigation` y la pinta
   antes del `<header>`. Así el cambio de título, descripción o acciones de la pantalla activa no
   mueve las pestañas. `ListLayout` y `DetailLayout` solo pasan la prop. No es un componente
   nuevo con decenas de casos: es un espacio más en el encabezado que ya usan todas las pantallas.
2. **El título nombra la pantalla activa.** Solicitudes, Mi cuenta, Usuarios, Transferencias y
   Componentes y frecuencias usan su nombre como `h1` y tienen descripción propia. Desaparece el
   `h2` del cuerpo, que repetía el nombre de la pestaña. Los encabezados de Componentes y
   frecuencias suben un nivel (`h3` a `h2`, `h4` a `h3`) y conservan su tamaño visual. Las
   pantallas sin pestañas (Resumen, Sucursales, Suscripción, Auditoría, Archivos) no cambian.
3. **Un solo componente de pestañas.** `NavigationTabs` acepta, además de enlaces, botones que
   cambian una vista sin cambiar la ruta (`aria-pressed`). Máquinas/Solicitudes y Configuración de
   cuenta ya no tienen marcado ni CSS propios (`equipment-nav`, `private-header`). En móvil, la
   regla de dos pestañas por fila sale de `maintenance.css` (no tenía ámbito y solo se cargaba en
   algunas pantallas) y pasa al componente.
4. **Encabezado alineado arriba.** `.ids-page-header` usa `align-items: flex-start`. Con
   `flex-end`, el título bajaba cuando las acciones eran más altas que el bloque de texto (Órdenes,
   o «Actualizado a las…» bajo el botón).
5. **Migas solo en páginas internas.** En Tickets y Órdenes, la miga «Mantenimiento › …»
   empujaba el título y repetía lo que ya dicen las pestañas. `breadcrumbsFor` ya no la pinta en
   las raíces de pestaña. Detalle, Reportar falla y Asignar técnico la conservan.
6. **Espacio final en una sola capa.** `.shell-content` termina con `--space-8` (32 px). Se
   quitaron los rellenos inferiores propios de Mantenimiento, Órdenes/Reportar falla,
   Configuración, Avisos, Archivos y Plantillas (16–64 px), que antes se sumaban o faltaban. En
   móvil, la reserva de la barra inferior del shell sigue aparte. 32 px es una decisión de
   ritmo con un token existente, no una regla HIG.
7. **Ir al contenido sin desfases fijos.** El shell mide la altura real de la cabecera sticky y de
   la barra inferior (`ResizeObserver`) y las publica como `--shell-sticky-start/end`.
   `html:has(.shell)` las usa como `scroll-padding`. La plataforma aplica ese margen al salto
   `#main-content` y al desplazamiento por foco con Tab. Se retiraron los
   `scroll-margin` fijos (`calc(var(--space-16) * 2 + var(--space-8))`) de Máquinas, ficha de
   máquina y tabla de Mantenimiento. Siguen siendo un solo `main` y el mismo orden de Tab.
8. **Sucursal: foco al editar.** Igual que en la ficha de máquina: al abrir Editar se enfoca el
   primer campo. Al cancelar, descartar o guardar con éxito, el foco vuelve a «Editar». Si ya no
   existe, va a `main`. La validación nativa del navegador y el conflicto de versión dejan el foco
   en el formulario.
9. **Filtros reutilizables.** `FilterPanel` es el grupo de filtros que ya tenía `ListLayout`:
   visibles desde 768 px, plegados en móvil tras «Filtros (n)», con `aria-expanded`,
   `aria-controls` y un grupo con nombre. `ListLayout` lo usa sin cambiar su comportamiento. Cada
   módulo conserva su formulario, su URL y su regla de aplicación. La migración de Órdenes queda
   para UXD-17. No se tocó lo resuelto en UXD-16.

## Antes y después

Posición en el documento (px). Tablas completas en `tmp/uxd15/*/geometry.json` (ignorado por git).

| Pantalla (1280)    | Título antes | Pestañas antes | Título después | Pestañas después |
| ------------------ | -----------: | -------------: | -------------: | ---------------: |
| Máquinas           |    125 · 24p |            221 |      199 · 24p |              125 |
| Solicitudes        |    173 · 32p |            255 |      199 · 24p |              125 |
| Calendario / Lista |    179 · 24p |            255 |      199 · 24p |              125 |
| Tickets            |    163 · 24p |            243 |      199 · 24p |              125 |
| Órdenes            |    216 · 32p |            277 |      199 · 24p |              125 |
| Configuración      |    173 · 32p |            255 |      199 · 24p |              125 |
| Avisos             |    226 · 32p |              — |      147 · 24p |                — |

Con los mismos datos, a 390, 768, 1440 y 1920 px, el título y las pestañas quedan en la misma
posición dentro de cada grupo de pantallas hermanas. Los grupos son Máquinas/Solicitudes,
Calendario/Lista/Tickets/Órdenes y las cuatro pestañas de Configuración. A 390 px, el título baja
según cuántas filas ocupan las pestañas (una fila para dos, dos filas para cuatro). Ninguna de las
70 combinaciones (14 pantallas × 5 anchos) tiene desborde horizontal ni más de un `main`. El
espacio final mide 32 px en todas; antes medía entre 0 y 64 px. Solicitudes mide más porque su
contenido es corto y el shell ocupa el alto de la ventana.

| Antes                                                          | Después                                                            |
| -------------------------------------------------------------- | ------------------------------------------------------------------ |
| ![Máquinas antes](capturas/antes-maquinas--1280.png)           | ![Máquinas después](capturas/despues-maquinas--1280.png)           |
| ![Solicitudes antes](capturas/antes-solicitudes--1280.png)     | ![Solicitudes después](capturas/despues-solicitudes--1280.png)     |
| ![Tickets antes](capturas/antes-tickets--1280.png)             | ![Tickets después](capturas/despues-tickets--1280.png)             |
| ![Órdenes antes](capturas/antes-ordenes--1280.png)             | ![Órdenes después](capturas/despues-ordenes--1280.png)             |
| ![Configuración antes](capturas/antes-configuracion--1280.png) | ![Configuración después](capturas/despues-configuracion--1280.png) |

Otras capturas:

- [Configuración a 390 px](capturas/despues-configuracion--390.png): pestañas en dos filas.
- [Ir al contenido a 390](capturas/saltar-contenido--390.png) y
  [a 768](capturas/saltar-contenido--768.png): Tab, Enter y Tab. El destino queda bajo la
  cabecera y el foco se ve.
- [Final de Tickets a 1280](capturas/tickets-final--1280.png): 32 px tras la tabla.
- [Sucursal tras Cancelar](capturas/sucursal-cancelar-foco--1280.png): el foco vuelve a Editar.

## Pruebas

Regresiones nuevas:

- `tests/e2e/accessibility/uxd-frame.spec.ts`:
  - Pestañas y título en la misma posición, con el nombre real de cada pantalla, a 390 y 1280.
  - Tickets Lista/Bloques, página larga y corta (`metric=unassigned`) en los cinco anchos: espacio
    final entre 32 y 64 px, último control encima de la barra móvil y sin desborde.
  - Ir al contenido en Mantenimiento, Tickets y Máquinas a 390 y 768 px y con zoom del 200 %: el
    destino y el título quedan bajo la cabecera, el siguiente Tab cae dentro de `main`, es visible
    y tiene contorno.
  - Sucursal Editar → Cancelar, descartar, error de validación y Guardar, con teclado, a 390 y 1280. Más un conflicto de versión. El foco nunca queda en `BODY`.
- `packages/ui`: `PageHeader` pone `navigation` antes del título y fuera del `<header>`.
  `FilterPanel` funciona solo y sin filtros activos. `NavigationTabs` con botones (`aria-pressed`,
  sin enlaces, axe).
- `navigation.test.tsx`: sin miga en las raíces de pestaña; las páginas internas la conservan.
- Historias: «Pestañas de sección», «Panel de filtros» (escritorio y móvil) y «Vistas en la misma
  página» de NavigationTabs.

Comprobaciones ejecutadas:

- Locales, todas en verde: `pnpm turbo run build --filter="@ice24/private-web^..."`,
  `prettier --check`, `eslint --max-warnings 0`, `pnpm typecheck`, `tsc -p tsconfig.review.json`,
  `check:boundaries`, `check:infra`, `check:identity`, `check:colors`, `check:contrast`,
  `check:catalog` y `pnpm test` (1 488 pruebas).
- Contenedor oficial (`mcr.microsoft.com/playwright:v1.62.1-noble`):
  - `visual`: 2 392 pruebas; se regeneraron 1 546 baselines.
  - `accessibility`, `maintenance` y `maintenance-offline`: 2 117 en verde. Las 89 que fallaron
    eran las capturas de página completa de UXD-14 (`uxd14-*`), que crecieron por el espacio
    final. Se regeneraron y la nueva corrida de esa especificación pasa completa.
  - La especificación UXD-00 «volver conserva filtros…» es inestable. Durante la transición
    a `/plantillas/detalle` hay dos `main` un momento. También falla en `main` (`9f62154`, 1 de 3
    repeticiones), así que no viene de este cambio.

## Limitaciones y pendientes

- Baselines: 1 546 PNG cambiaron en el contenedor oficial. Casi todas por el espacio final de
  32 px (capturas de página completa) y por la alineación superior del encabezado. Este cambio
  global también afecta a pantallas sin pestañas: en listas y detalles con acciones (Sucursales,
  ficha de máquina, detalle de orden) los botones quedan a la altura del bloque del título, no de
  su última línea. Conviene revisarlo expresamente en la aprobación UX.

- Las baselines visuales regeneradas en el contenedor oficial acompañan este cambio. Según
  `docs/qa/phase-6/ui-quality.md`, integrarlo requiere la aprobación UX de cada pantalla cambiada.
  Una baseline nueva no prueba que el diseño sea correcto.
- El contraste de las pestañas tipo botón reutiliza los colores ya aprobados de `NavigationTabs`
  (`check:contrast`). No se midieron colores nuevos porque no se agregaron.
- Fuera de alcance, sin cambios: cuerpo de Avisos («Fechas en UTC» sigue en la descripción) y
  filtros de Órdenes (`<details>`, UXD-17). Tampoco Perfil ni el control nativo «Choose File» de
  Solicitudes. El Centro de sincronización y el detalle de ticket mantienen su composición propia.
- La hora de «Actualizado a las…» de Solicitudes/Configuración se formatea sin zona fija y la de
  Máquinas en `America/Mexico_City`. Es anterior a este cambio y no se tocó.
- Revisión con lector de pantalla real (NVDA/TalkBack): no se hizo en este paso. La cubren los
  recorridos SR pendientes.
