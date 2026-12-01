# UXD-14 · Inventario de capturas de las excepciones aprobadas

Este inventario corresponde exclusivamente a los cambios de marco de
`apps/private-web/src/features/work-orders/execution-page.tsx` y
`apps/private-web/src/features/navigation/deep-link-prompt.tsx`. Los nombres de PNG
se resuelven dentro de `tests/visual/__screenshots__/`.

Las 20 capturas focalizadas se generan en
`tests/e2e/accessibility/uxd-visual-adjustments.spec.ts`, con los cinco anchos
360, 768, 1280, 1600 y 1920. Fueron abiertas individualmente y su revisión visual
está documentada en [review-exceptions.md](./review-exceptions.md). Se verifica el
marco común, la alineación del grupo y el título, el máximo de lectura de 60rem,
la ausencia de desborde horizontal y axe.

| Captura nueva                           | Componente             | Estado                                      |
| --------------------------------------- | ---------------------- | ------------------------------------------- |
| `uxd14-enlace-otra-cuenta--360.png`     | `deep-link-prompt.tsx` | Cambio a otra cuenta                        |
| `uxd14-enlace-otra-cuenta--768.png`     | `deep-link-prompt.tsx` | Cambio a otra cuenta                        |
| `uxd14-enlace-otra-cuenta--1280.png`    | `deep-link-prompt.tsx` | Cambio a otra cuenta                        |
| `uxd14-enlace-otra-cuenta--1600.png`    | `deep-link-prompt.tsx` | Cambio a otra cuenta                        |
| `uxd14-enlace-otra-cuenta--1920.png`    | `deep-link-prompt.tsx` | Cambio a otra cuenta                        |
| `uxd14-enlace-sin-permiso--360.png`     | `deep-link-prompt.tsx` | Enlace sin permiso                          |
| `uxd14-enlace-sin-permiso--768.png`     | `deep-link-prompt.tsx` | Enlace sin permiso                          |
| `uxd14-enlace-sin-permiso--1280.png`    | `deep-link-prompt.tsx` | Enlace sin permiso                          |
| `uxd14-enlace-sin-permiso--1600.png`    | `deep-link-prompt.tsx` | Enlace sin permiso                          |
| `uxd14-enlace-sin-permiso--1920.png`    | `deep-link-prompt.tsx` | Enlace sin permiso                          |
| `uxd14-execution-unavailable--360.png`  | `execution-page.tsx`   | Orden no disponible; ID inválido            |
| `uxd14-execution-unavailable--768.png`  | `execution-page.tsx`   | Orden no disponible; ID inválido            |
| `uxd14-execution-unavailable--1280.png` | `execution-page.tsx`   | Orden no disponible; ID inválido            |
| `uxd14-execution-unavailable--1600.png` | `execution-page.tsx`   | Orden no disponible; ID inválido            |
| `uxd14-execution-unavailable--1920.png` | `execution-page.tsx`   | Orden no disponible; ID inválido            |
| `uxd14-execution-error--360.png`        | `execution-page.tsx`   | Consulta de la ejecución; orden inexistente |
| `uxd14-execution-error--768.png`        | `execution-page.tsx`   | Consulta de la ejecución; orden inexistente |
| `uxd14-execution-error--1280.png`       | `execution-page.tsx`   | Consulta de la ejecución; orden inexistente |
| `uxd14-execution-error--1600.png`       | `execution-page.tsx`   | Consulta de la ejecución; orden inexistente |
| `uxd14-execution-error--1920.png`       | `execution-page.tsx`   | Consulta de la ejecución; orden inexistente |

Los dos estados de ejecución son distintos: el ID inválido activa «Orden no
disponible»; un UUID válido de una orden inexistente, con autorización disponible,
activa «Consulta de la ejecución». La prueba exige el título exacto de cada rama.
Las dos rutas de enlace reutilizan las selecciones de la galería: cuenta accesible
distinta de la actual y cuenta ajena o inexistente, respectivamente.

Las baselines existentes relacionadas se generan en
`tests/visual/screens.visual.ts`, a partir de `tests/visual/ux-review.routes.ts`.
Sus sufijos son `movil` (375), `tableta` (768), `escritorio` (1280) y
`escritorio-amplio` (1440). Los estados `error` y `offline` de
`ui-wo-02` (ejecutar), `ui-wo-03` (cerrar) y `ui-wo-04` (revisar) fallan antes
de consultar la ejecución y muestran «Orden no disponible». La segunda rama de
error queda cubierta por las cinco capturas focalizadas `execution-error`.

El inventario del 28 de noviembre de 2026 confirma 20 capturas focalizadas nuevas y, entre las 32 baselines existentes relacionadas, 18 archivos modificados y 14 sin cambios. Las dos capturas de enlaces a 1440 ya terminaron de regenerarse antes de cerrar esta comparación.

La tabla siguiente compara SHA-256 de la copia regenerada en
`ice24-uxd14-qa:/work/tests/visual/__screenshots__/` con la baseline local anterior
a la copia de resultados. Un hash diferente confirma que el archivo cambió, pero
no atribuye todos sus píxeles a estos dos componentes: el marco y el menú comunes
también se modifican en UXD-14. Este inventario por hash **no declara una revisión
visual individual de estas 32 baselines existentes**.

| Baseline existente relacionada                           | Resultado de la comparación   |
| -------------------------------------------------------- | ----------------------------- |
| `enlace-otra-cuenta--cambiar--escritorio-amplio.png`     | Modificada (SHA-256 distinto) |
| `enlace-otra-cuenta--cambiar--escritorio.png`            | Modificada (SHA-256 distinto) |
| `enlace-otra-cuenta--cambiar--movil.png`                 | Sin cambio (SHA-256 idéntico) |
| `enlace-otra-cuenta--cambiar--tableta.png`               | Modificada (SHA-256 distinto) |
| `enlace-sin-permiso--sin-permiso--escritorio-amplio.png` | Modificada (SHA-256 distinto) |
| `enlace-sin-permiso--sin-permiso--escritorio.png`        | Modificada (SHA-256 distinto) |
| `enlace-sin-permiso--sin-permiso--movil.png`             | Sin cambio (SHA-256 idéntico) |
| `enlace-sin-permiso--sin-permiso--tableta.png`           | Modificada (SHA-256 distinto) |
| `ui-wo-02--error--escritorio-amplio.png`                 | Modificada (SHA-256 distinto) |
| `ui-wo-02--error--escritorio.png`                        | Modificada (SHA-256 distinto) |
| `ui-wo-02--error--movil.png`                             | Sin cambio (SHA-256 idéntico) |
| `ui-wo-02--error--tableta.png`                           | Sin cambio (SHA-256 idéntico) |
| `ui-wo-02--offline--escritorio-amplio.png`               | Modificada (SHA-256 distinto) |
| `ui-wo-02--offline--escritorio.png`                      | Modificada (SHA-256 distinto) |
| `ui-wo-02--offline--movil.png`                           | Sin cambio (SHA-256 idéntico) |
| `ui-wo-02--offline--tableta.png`                         | Sin cambio (SHA-256 idéntico) |
| `ui-wo-03--error--escritorio-amplio.png`                 | Modificada (SHA-256 distinto) |
| `ui-wo-03--error--escritorio.png`                        | Modificada (SHA-256 distinto) |
| `ui-wo-03--error--movil.png`                             | Sin cambio (SHA-256 idéntico) |
| `ui-wo-03--error--tableta.png`                           | Sin cambio (SHA-256 idéntico) |
| `ui-wo-03--offline--escritorio-amplio.png`               | Modificada (SHA-256 distinto) |
| `ui-wo-03--offline--escritorio.png`                      | Modificada (SHA-256 distinto) |
| `ui-wo-03--offline--movil.png`                           | Sin cambio (SHA-256 idéntico) |
| `ui-wo-03--offline--tableta.png`                         | Sin cambio (SHA-256 idéntico) |
| `ui-wo-04--error--escritorio-amplio.png`                 | Modificada (SHA-256 distinto) |
| `ui-wo-04--error--escritorio.png`                        | Modificada (SHA-256 distinto) |
| `ui-wo-04--error--movil.png`                             | Sin cambio (SHA-256 idéntico) |
| `ui-wo-04--error--tableta.png`                           | Sin cambio (SHA-256 idéntico) |
| `ui-wo-04--offline--escritorio-amplio.png`               | Modificada (SHA-256 distinto) |
| `ui-wo-04--offline--escritorio.png`                      | Modificada (SHA-256 distinto) |
| `ui-wo-04--offline--movil.png`                           | Sin cambio (SHA-256 idéntico) |
| `ui-wo-04--offline--tableta.png`                         | Sin cambio (SHA-256 idéntico) |

Los estados normales, de carga, vacíos y por persona de las rutas `ui-wo-02/03/04`
no se incluyen como cambios directos de estas dos excepciones: sus pantallas
normales usan `ExecutionScreen`, cuyo ajuste de marco se documenta dentro del
alcance general de UXD-14.
