# UXD-14: revisión visual de Resumen, listas y detalles

Se abrieron individualmente las 25 capturas siguientes con `view_image`. Las imágenes revisadas están en `tests/visual/__screenshots__/`. Esta revisión visual complementa las comprobaciones automatizadas de geometría; no sustituye sus mediciones del DOM.

En las 25 capturas el texto del grupo coincide con el borde izquierdo del título y no se observa recorte ni desborde horizontal. A 1920, el marco completo queda centrado en el espacio disponible junto al menú lateral. Los dos detalles conservan el contenido de lectura alineado a la izquierda dentro de ese mismo marco, con un ancho máximo visual de 60rem.

| Captura revisada                     | Resultado                                                                |
| ------------------------------------ | ------------------------------------------------------------------------ |
| `uxd14-resumen--360.png`             | Conforme; gráficas compactas y pistas visibles.                          |
| `uxd14-resumen--768.png`             | Conforme; gráficas compactas y pistas visibles.                          |
| `uxd14-resumen--1280.png`            | Conforme; grupos de tickets apilados, sin estirar la tarjeta vecina.     |
| `uxd14-resumen--1600.png`            | Conforme; grupos de tickets en paralelo y tarjetas con alto propio.      |
| `uxd14-resumen--1920.png`            | Conforme; marco centrado, grupos en paralelo y tarjetas con alto propio. |
| `uxd14-maquinas--360.png`            | Conforme; registros en tarjetas sin recorte.                             |
| `uxd14-maquinas--768.png`            | Conforme; registros en tarjetas sin recorte.                             |
| `uxd14-maquinas--1280.png`           | Conforme; registros en tarjetas sin recorte.                             |
| `uxd14-maquinas--1600.png`           | Conforme; tabla legible dentro del marco.                                |
| `uxd14-maquinas--1920.png`           | Conforme; tabla dentro del marco centrado.                               |
| `uxd14-machine-record--360.png`      | Conforme; detalle adaptable sin recorte.                                 |
| `uxd14-machine-record--768.png`      | Conforme; detalle adaptable sin recorte.                                 |
| `uxd14-machine-record--1280.png`     | Conforme; contenido de lectura a la izquierda.                           |
| `uxd14-machine-record--1600.png`     | Conforme; contenido de lectura a la izquierda.                           |
| `uxd14-machine-record--1920.png`     | Conforme; lectura a la izquierda del marco centrado.                     |
| `uxd14-sucursales--360.png`          | Conforme; registros en tarjetas sin recorte.                             |
| `uxd14-sucursales--768.png`          | Conforme; registros en tarjetas sin recorte.                             |
| `uxd14-sucursales--1280.png`         | Conforme; tabla legible dentro del marco.                                |
| `uxd14-sucursales--1600.png`         | Conforme; tabla legible dentro del marco.                                |
| `uxd14-sucursales--1920.png`         | Conforme; tabla dentro del marco centrado.                               |
| `uxd14-sucursales-detalle--360.png`  | Conforme; datos y máquinas adaptados sin recorte.                        |
| `uxd14-sucursales-detalle--768.png`  | Conforme; datos y máquinas adaptados sin recorte.                        |
| `uxd14-sucursales-detalle--1280.png` | Conforme; lectura a la izquierda, tablas contenidas.                     |
| `uxd14-sucursales-detalle--1600.png` | Conforme; lectura a la izquierda, tablas contenidas.                     |
| `uxd14-sucursales-detalle--1920.png` | Conforme; lectura a la izquierda del marco centrado.                     |

La barra de estado de máquinas es delgada y su leyenda mantiene juntos color, número y nombre. Los tickets muestran «Por estado» y «Por prioridad» con «n de 7»; las pistas permiten distinguir la proporción del total. Las órdenes presentan nombre, número y pista en una lista compacta. Las tarjetas del tablero conservan su alto propio aunque su vecina tenga más contenido.

Observación menor: en Resumen a 360 y 768 el rótulo del KPI «Mantenimientos» puede partirse dentro de la palabra. El texto sigue completo y no produce desborde; no se modificó este rótulo ni su estilo en esta revisión.

## Comparación antes/después

También se abrieron individualmente estas cuatro capturas de `docs/qa/uxd-14/before/` y se compararon con sus pantallas correspondientes:

| Captura anterior   | Cambio observado                                                                                                                                                             |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `resumen-1600.png` | «Inicio» pasa a compartir borde con el título; barra y leyenda de máquinas compactas; tickets agrupados y proporcionales al total; tarjetas sin alto impuesto por su vecina. |
| `resumen-1920.png` | Los cambios anteriores y un marco de contenido centrado, en lugar de ocupar todo el espacio lateral disponible.                                                              |
| `detalle-1600.png` | «Operación» y título comparten borde; el detalle de sucursal usa el ancho de lectura, con tablas y tarjetas contenidas.                                                      |
| `detalle-1920.png` | El detalle de sucursal permanece alineado al borde izquierdo del marco común centrado, en lugar de estirarse hasta el borde derecho de la pantalla.                          |

No se encontraron defectos visuales bloqueantes en este conjunto.
