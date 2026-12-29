# UXD-39 · Control sanitario en la demo

Para revisar [los criterios de Andrés en #123](https://github.com/ice24vending/ICE24OS/issues/123#issuecomment-7796640272), elige Dueño, Hielo Polar del Norte y «Con datos».

| Criterio                      | Evidencia                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tres accesos directos         | Menú Control sanitario y pestañas de [Bitácora](../../../tests/visual/__screenshots__/sanitario-bitacora--normal--escritorio.png), [Análisis](../../../tests/visual/__screenshots__/sanitario-analisis--normal--escritorio.png) y [Verificaciones](../../../tests/visual/__screenshots__/sanitario-verificaciones--normal--escritorio.png).                                                                |
| Registros y evidencia         | Cada ficha identifica sucursal, máquina, fecha, responsable, tipo, resultado, evidencia y seguimiento. Ejemplos de [lecturas](../../../tests/visual/__screenshots__/sanitario-lectura--normal--escritorio.png), [informe](../../../tests/visual/__screenshots__/sanitario-informe--normal--escritorio.png) y [hallazgo](../../../tests/visual/__screenshots__/sanitario-hallazgo--normal--escritorio.png). |
| Vínculo sin recaptura         | [OT-000015](../../../tests/visual/__screenshots__/sanitario-ot--normal--escritorio.png) ↔ [sanitización del depósito](../../../tests/visual/__screenshots__/sanitario-orden--normal--escritorio.png). La ficha toma equipo, responsable y folio de la orden.                                                                                                                                               |
| Datos ficticios y referencias | Aviso visible en las tres secciones. Cada 4 días es un ejemplo de Dirección para la bitácora. El semáforo sólo compara la muestra con la referencia.                                                                                                                                                                                                                                                       |
| Roles y aislamiento           | [Vitest](../../../apps/private-web/src/server/demo/sanitary.test.ts) y [Playwright](../../../tests/e2e/accessibility/uxd-39.spec.ts) cubren los seis perfiles, cuenta, sucursal, máquina, lectura, navegación con teclado, nombres accesibles, retorno y 404 sin demo.                                                                                                                                     |
| Auditor QA ICE24OS            | Pendiente antes de fusionar. El issue sigue abierto hasta la Fase 8.                                                                                                                                                                                                                                                                                                                                       |

La demo reutiliza Plantillas. Para consultar se requieren permisos de lectura de equipos, archivos y órdenes. El operador ICE24 carece del de archivos. Sólo Dueño y Administrador de sucursal con cuenta activa pueden simular una lectura dentro de su alcance, usando revisión de órdenes y carga de archivos. El simulador devuelve un folio de ejemplo sin guardar mediciones. Los informes y fotos se describen con datos ficticios. Reportes aún no tiene pantalla en esta base.

## Límites de ejemplo

| Muestra y parámetro                           | Referencia, sin validar | DOF                                                                                                     |
| --------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------- |
| Abastecimiento · pH                           | 6.5 a 8.5               | [NOM-127-SSA1-2021](https://sidof.segob.gob.mx/notas/docFuente/5650705), tabla 1                        |
| Abastecimiento clorado · cloro residual libre | 0.2 a 1.5 mg/L          | NOM-127, 5.8.1 y tabla 9                                                                                |
| Abastecimiento · sólidos disueltos totales    | Hasta 1000 mg/L         | NOM-127, tabla 2                                                                                        |
| Abastecimiento · turbidez                     | Hasta 3 UNT             | NOM-127, tabla 1, nota a, a partir del segundo año posterior a la entrada en vigor                      |
| Agua envasada y hielo preenvasado · turbidez  | Hasta 3 UNT             | [NOM-201-SSA1-2015](https://sidof.segob.gob.mx/notas/docFuente/5420977), 5.1.5.1.1 y 5.2.2.1 para hielo |

Todos los límites llevan «referencia, sin validar». Si faltan el valor o el límite, el resultado es «No evaluable». [Pruebas del semáforo](../../../apps/private-web/src/features/sanitary/model.test.ts).

## Pruebas

Pasaron `pnpm check` (1838 pruebas), la compilación, la integración en serie (259) y el recorrido dirigido (75, incluidas 17 de UXD-39). Se probaron 320, 360, 390, 640, 768, 1280, 1440 y 1920 px, zoom CSS al 200 %, textos largos, teclado y nombres accesibles.

Playwright regeneró las referencias con `--update-snapshots=all`. Se conservaron [36 nuevas y 899 modificadas](sanitario.txt) por las pantallas, el menú y la orden. Se restauraron por ruta [241 variaciones ajenas](restauradas.txt) y [20 capturas de las fases 5 y 6](fases-restauradas.txt).

La comparación con `--update-snapshots=none` terminó con 5333 pruebas aprobadas al primer intento y una inestable. En Administración ICE24, al cargar a 1280 px, el menú se desplazó 20 px. Pasaron el reintento automático y la verificación aislada (2/2) sin cambiar las referencias ni las tolerancias.

## Fase 8

Siguen pendientes la validación sanitaria de límites y frecuencias, el alcance del muestreo y de los expedientes, los formatos, permisos y aprobaciones definitivos, el almacenamiento y la revisión jurídica antes de cualquier publicación ([#119](https://github.com/ice24vending/ICE24OS/issues/119)). Esta entrega no activa restricciones ni publica resultados.
