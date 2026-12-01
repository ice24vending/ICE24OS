# UXD-14 · Revisión visual de cuentas con 0, 1 y pocos registros

Revisión realizada el 28 de noviembre de 2026. Se abrieron individualmente con
`view_image` los 15 PNG generados en el contenedor y copiados a
`tmp/uxd14-review-final/`. Los nombres siguientes identifican las capturas de
referencia de `tests/visual/__screenshots__/`.

En las 15 capturas, «Inicio» y «Resumen» comparten el borde izquierdo. No se observa
desborde horizontal. A 1920 px, el marco queda centrado en el área disponible junto
al menú. Las mediciones exactas del DOM se verifican en Playwright; esta revisión
documenta la inspección visual.

Las gráficas de tickets con cero registros muestran «Sin tickets reportados hoy»
en una línea y no dibujan barras. Las órdenes sin actividad muestran «Sin órdenes
activas», también en una línea. Con un ticket aparecen «1 de 1» y «0 de 1»; con tres,
«2 de 3», «1 de 3» y «0 de 3». La longitud visible corresponde a esas proporciones
y las categorías con valor cero conservan su pista. Los subtítulos «Por estado» y
«Por prioridad» separan las dos distribuciones. La barra operativa es delgada y su
leyenda reúne color, número y nombre. Las tarjetas mantienen su alto según el
contenido.

| Captura                                    | Resultado | Observación                                                                                           |
| ------------------------------------------ | --------- | ----------------------------------------------------------------------------------------------------- |
| `uxd14-resumen-operation-empty--360.png`   | Conforme  | Tickets y responsables vacíos compactos. Vista rápida vacía corregida, legible y sin partir palabras. |
| `uxd14-resumen-operation-single--360.png`  | Conforme  | Grupos apilados, pistas de cero y denominadores legibles; una orden compacta.                         |
| `uxd14-resumen-operation-small--360.png`   | Conforme  | Proporciones de un tercio y dos tercios; dos responsables con número y pista.                         |
| `uxd14-resumen-operation-empty--768.png`   | Conforme  | Pista operativa de cero visible; tickets y órdenes sin barras vacías.                                 |
| `uxd14-resumen-operation-single--768.png`  | Conforme  | Grupos de tickets en paralelo; leyenda de máquinas en línea.                                          |
| `uxd14-resumen-operation-small--768.png`   | Conforme  | Ceros y proporciones claramente diferenciados; contenido dentro del marco.                            |
| `uxd14-resumen-operation-empty--1280.png`  | Conforme  | Tarjetas vacías con alto propio; vista rápida vacía legible.                                          |
| `uxd14-resumen-operation-single--1280.png` | Conforme  | Grupos de tickets apilados por el ancho de la tarjeta; máquinas no se estira a ese alto.              |
| `uxd14-resumen-operation-small--1280.png`  | Conforme  | Etiquetas, cifras y pistas alineadas; responsables compactos.                                         |
| `uxd14-resumen-operation-empty--1600.png`  | Conforme  | Mensajes vacíos en una línea y pista operativa completa.                                              |
| `uxd14-resumen-operation-single--1600.png` | Conforme  | Grupos en paralelo; una orden sin aumentar innecesariamente el alto.                                  |
| `uxd14-resumen-operation-small--1600.png`  | Conforme  | Denominador tres coherente en ambos grupos; alturas independientes.                                   |
| `uxd14-resumen-operation-empty--1920.png`  | Conforme  | Marco centrado; mensajes vacíos compactos y legibles.                                                 |
| `uxd14-resumen-operation-single--1920.png` | Conforme  | Marco centrado; barra completa para «1 de 1», pistas de cero y leyenda en línea.                      |
| `uxd14-resumen-operation-small--1920.png`  | Conforme  | Marco centrado; proporciones y denominadores correctos, sin recorte.                                  |

En las capturas de página completa de 360 px, la barra inferior y el selector Demo
se dibujan en su posición fija respecto del viewport de 1000 px y ocultan parte de
la leyenda operativa en la imagen. Esto limita la inspección de esa zona de esos
PNG; las capturas de mayor ancho muestran la leyenda completa.

Durante la revisión se detectó y corrigió un defecto visual previo fuera de las
gráficas: el estado vacío de «Vista rápida de máquinas» a 360 px quedaba en una
columna estrecha, partía palabras y aumentaba mucho su altura. También se abrió el
baseline anterior `resumen--vacio--movil.png` de 375 px, que presentaba el mismo
problema. Resumen ahora muestra ese estado directamente fuera de la tabla. Se
volvieron a abrir individualmente las cinco capturas `operation-empty` regeneradas
en 360, 768, 1280, 1600 y 1920 px: el texto aprovecha el ancho de la tarjeta y queda
legible en todos los casos. No se detectaron defectos bloqueantes pendientes.

Como observación menor, el KPI «Mantenimientos» parte la palabra en los anchos de
360 y 768 px, sin ocultar texto.
