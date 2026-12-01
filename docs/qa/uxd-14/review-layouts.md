# UXD-14 · Revisión visual de layouts

Revisión individual de 25 PNG generados en el contenedor, abiertos con `view_image`.
En todas las capturas el texto del grupo y el título comparten visualmente el borde
izquierdo; no se observa desborde horizontal ni texto recortado por el marco. A 1920 px
el contenido tiene margen a ambos lados del área situada junto a la barra lateral.
Las mediciones exactas de alineación corresponden a las aserciones geométricas de Playwright.

Las imágenes revisadas están en `tests/visual/__screenshots__/`; sus nombres se registran abajo.
Esta revisión cubre el escenario de datos presente en cada imagen, no atribuye a estas
capturas cobertura de estados vacíos que no muestran. La barra inferior y el selector Demo
son elementos fijos: aparecen superpuestos a su posición de viewport en las capturas de
página completa de 360 px.

| Captura                                | Resultado | Observación                                                             |
| -------------------------------------- | --------- | ----------------------------------------------------------------------- |
| `uxd14-avisos--360.png`                | Conforme  | Una columna; tarjetas y acciones dentro del gutter.                     |
| `uxd14-avisos--768.png`                | Conforme  | KPI en tres columnas; alertas legibles.                                 |
| `uxd14-avisos--1280.png`               | Conforme  | Lista y panel de detalle alineados; vacío del panel compacto.           |
| `uxd14-avisos--1600.png`               | Conforme  | Lista y panel de detalle sin estiramiento vertical.                     |
| `uxd14-avisos--1920.png`               | Conforme  | Marco centrado; grupo y título comparten borde.                         |
| `uxd14-archivos--360.png`              | Conforme  | Tabla convertida en tarjetas; nombres largos envuelven.                 |
| `uxd14-archivos--768.png`              | Conforme  | Tabla contenida; botones envuelven sin recorte.                         |
| `uxd14-archivos--1280.png`             | Conforme  | Carga y listado usan el marco completo.                                 |
| `uxd14-archivos--1600.png`             | Conforme  | Tabla y acciones contenidas.                                            |
| `uxd14-archivos--1920.png`             | Conforme  | Marco centrado; fila y acciones caben completas.                        |
| `uxd14-suscripcion--360.png`           | Conforme  | Tarjetas apiladas; texto y controles contenidos.                        |
| `uxd14-suscripcion--768.png`           | Conforme  | Una columna adecuada al ancho disponible.                               |
| `uxd14-suscripcion--1280.png`          | Conforme  | Dos tarjetas en cuadrícula, alturas independientes.                     |
| `uxd14-suscripcion--1600.png`          | Conforme  | Dos tarjetas alineadas arriba.                                          |
| `uxd14-suscripcion--1920.png`          | Conforme  | Marco centrado; dos tarjetas con alturas según contenido.               |
| `uxd14-auditoria--360.png`             | Conforme  | Listado en tarjetas; paginación envuelve.                               |
| `uxd14-auditoria--768.png`             | Conforme  | Tabla contenida; algunos nombres se parten entre letras, sin ocultarse. |
| `uxd14-auditoria--1280.png`            | Conforme  | Tabla completa y filtros contenidos.                                    |
| `uxd14-auditoria--1600.png`            | Conforme  | Filtros y tabla aprovechan el marco.                                    |
| `uxd14-auditoria--1920.png`            | Conforme  | Marco centrado; grupo, título y tabla alineados.                        |
| `uxd14-configuracion-cuenta--360.png`  | Conforme  | Tarjetas apiladas; título y menú envuelven.                             |
| `uxd14-configuracion-cuenta--768.png`  | Conforme  | Tarjetas apiladas; campos distribuidos dentro de cada tarjeta.          |
| `uxd14-configuracion-cuenta--1280.png` | Conforme  | Dos tarjetas en cuadrícula, alturas independientes.                     |
| `uxd14-configuracion-cuenta--1600.png` | Conforme  | Cuadrícula de dos tarjetas y campos legibles.                           |
| `uxd14-configuracion-cuenta--1920.png` | Conforme  | Marco centrado; cuadrícula compacta sin estirar las tarjetas.           |

No se detectaron defectos nuevos del marco ni de las cuadrículas. La partición de nombres
cortos en algunas celdas de Auditoría a 768 px se deja anotada como observación de legibilidad;
no hay recorte y esta revisión no establece que sea una regresión de UXD-14.
