# UXD-14 · Revisión de enlaces y estados de ejecución

El 28 de noviembre de 2026 se abrieron individualmente con `view_image` las 20
capturas siguientes de `tmp/uxd14-review-final/`.

En todas, el título comienza en el mismo borde que el texto del grupo. Los mensajes
y las acciones caben dentro del marco de lectura; a 1920 px ese contenido continúa
alineado a la izquierda del marco común, sin centrarse por separado. No se observa
desborde horizontal ni texto recortado. En móvil, los títulos largos envuelven y los
botones permanecen completos.

La revisión del cambio de código confirmó que se conserva el `padding-block`
anterior de `.private-shell`, así como textos, enlaces, permisos y acciones. Esta
revisión de capturas no mide por sí sola la equivalencia del espaciado vertical
anterior ni el comportamiento de esas acciones.

| Captura                                 | Resultado                                                                     |
| --------------------------------------- | ----------------------------------------------------------------------------- |
| `uxd14-enlace-otra-cuenta--360.png`     | Conforme; mensaje y botón de cambio completos.                                |
| `uxd14-enlace-sin-permiso--360.png`     | Conforme; mensaje de acceso contenido.                                        |
| `uxd14-execution-unavailable--360.png`  | Conforme; título en dos líneas y enlace de regreso visible.                   |
| `uxd14-execution-error--360.png`        | Conforme; muestra «Consulta de la ejecución» y conserva el regreso a órdenes. |
| `uxd14-enlace-otra-cuenta--768.png`     | Conforme; grupo, migas y título alineados.                                    |
| `uxd14-enlace-sin-permiso--768.png`     | Conforme; mensaje legible y tarjeta dentro del gutter.                        |
| `uxd14-execution-unavailable--768.png`  | Conforme; mensaje y acción dentro del marco.                                  |
| `uxd14-execution-error--768.png`        | Conforme; muestra «Consulta de la ejecución» y conserva el regreso a órdenes. |
| `uxd14-enlace-otra-cuenta--1280.png`    | Conforme; contenido de lectura a la izquierda.                                |
| `uxd14-enlace-sin-permiso--1280.png`    | Conforme; tarjeta limitada al ancho de lectura.                               |
| `uxd14-execution-unavailable--1280.png` | Conforme; migas y título alineados con el grupo.                              |
| `uxd14-execution-error--1280.png`       | Conforme; muestra «Consulta de la ejecución» y conserva el regreso a órdenes. |
| `uxd14-enlace-otra-cuenta--1600.png`    | Conforme; botón y texto sin estiramiento.                                     |
| `uxd14-enlace-sin-permiso--1600.png`    | Conforme; tarjeta de lectura alineada al marco.                               |
| `uxd14-execution-unavailable--1600.png` | Conforme; tarjeta y enlace de regreso contenidos.                             |
| `uxd14-execution-error--1600.png`       | Conforme; muestra «Consulta de la ejecución» y conserva el regreso a órdenes. |
| `uxd14-enlace-otra-cuenta--1920.png`    | Conforme; texto comienza en el borde del marco común centrado.                |
| `uxd14-enlace-sin-permiso--1920.png`    | Conforme; tarjeta de lectura alineada a la izquierda del marco común.         |
| `uxd14-execution-unavailable--1920.png` | Conforme; título, migas y grupo alineados.                                    |
| `uxd14-execution-error--1920.png`       | Conforme; muestra «Consulta de la ejecución» y conserva el regreso a órdenes. |

Las cinco capturas `execution-error` se regeneraron con un identificador válido de
una orden inexistente y autorización disponible. Se abrieron nuevamente las cinco
imágenes finales: muestran «Consulta de la ejecución», el mensaje de error del
servicio y «Volver a órdenes». Así quedan revisadas por separado las dos ramas de
estado de ejecución, sin confundir un fallo de autorización con el de consulta.

No se detectaron defectos nuevos de marco, lectura o desborde en las 20 capturas
finales.
