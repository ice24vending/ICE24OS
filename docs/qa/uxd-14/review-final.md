# UXD-14 · Revisión final de estados sin permiso y capturas regeneradas

Revisión individual realizada el 28 de noviembre de 2026. Se abrieron con
`view_image` los 16 PNG enumerados abajo, disponibles durante la revisión en
`tmp/uxd14-review-final/`. Las seis capturas regeneradas se abrieron también desde
el primer lote, `tmp/uxd14-review/`, para compararlas.

En los diez estados «sin permiso», el texto del grupo, el título, la tarjeta y el
folio comparten el borde izquierdo del marco. El mensaje y el folio se ajustan a
360 px sin desborde ni recorte. A 1920 px el marco tiene margen a ambos lados del
área de contenido junto al menú. Esta inspección visual complementa las mediciones
geométricas automatizadas; no sustituye las aserciones del DOM.

| Captura                            | Resultado                                                      |
| ---------------------------------- | -------------------------------------------------------------- |
| `uxd14-auditoria-denied--360.png`  | Conforme; texto y folio envuelven dentro del gutter.           |
| `uxd14-trabajos-denied--360.png`   | Conforme; título completo y mensaje contenido.                 |
| `uxd14-auditoria-denied--768.png`  | Conforme; grupo, título y tarjeta alineados.                   |
| `uxd14-trabajos-denied--768.png`   | Conforme; mensaje legible y folio completo.                    |
| `uxd14-auditoria-denied--1280.png` | Conforme; marco junto al menú sin doble gutter.                |
| `uxd14-trabajos-denied--1280.png`  | Conforme; título y grupo comparten borde.                      |
| `uxd14-auditoria-denied--1600.png` | Conforme; tarjeta contenida y alineada.                        |
| `uxd14-trabajos-denied--1600.png`  | Conforme; texto y folio sin recorte.                           |
| `uxd14-auditoria-denied--1920.png` | Conforme; marco centrado en el área de contenido.              |
| `uxd14-trabajos-denied--1920.png`  | Conforme; marco centrado y título alineado al grupo.           |
| `uxd14-archivos--1920.png`         | Conforme; tabla, carga y acciones contenidas.                  |
| `uxd14-maquinas--1920.png`         | Conforme; filtros y columnas de tabla dentro del marco.        |
| `uxd14-perfil--1920.png`           | Conforme; contenido de lectura a la izquierda del marco común. |
| `uxd14-resumen--1920.png`          | Conforme; gráficas compactas y tarjetas con altura propia.     |
| `uxd14-suscripcion--1280.png`      | Conforme; dos tarjetas en cuadrícula sin estiramiento.         |
| `uxd14-suscripcion--1920.png`      | Conforme; cuadrícula dentro del marco centrado.                |

La comparación visual de las seis capturas regeneradas no mostró cambios de
geometría, contenido ni texto respecto del primer lote. Como comprobación
complementaria se compararon sus píxeles decodificados, sin modificar las imágenes:

| Captura regenerada            | Píxeles distintos | Área de la diferencia                                      |
| ----------------------------- | ----------------: | ---------------------------------------------------------- |
| `uxd14-archivos--1920.png`    |                 6 | Esquina inferior de la tarjeta, x=294–297, y=1432–1433.    |
| `uxd14-maquinas--1920.png`    |                 7 | Esquina inferior de la tarjeta, x=296–301, y=1245–1247.    |
| `uxd14-perfil--1920.png`      |                19 | Esquinas del borde superior del banner Demo, y=2–25.       |
| `uxd14-resumen--1920.png`     |                19 | Esquinas del borde superior del banner Demo, y=2–25.       |
| `uxd14-suscripcion--1280.png` |                15 | Esquinas inferiores de la tarjeta, x=280–749, y=1041–1043. |
| `uxd14-suscripcion--1920.png` |                19 | Esquinas del borde superior del banner Demo, y=2–25.       |

Estas diferencias mínimas se limitan al rasterizado de bordes redondeados. No se
detectaron defectos visuales nuevos en las capturas revisadas.

Se abrieron nuevamente las diez capturas `uxd14-{auditoria,trabajos}-denied` de los
cinco anchos después de aplicar la máscara de captura a
`.destination-denied__reference code`, igual que en la suite visual existente.
La máscara estabiliza el UUID aleatorio del folio; no cambia la interfaz del
producto. El resto de la composición permanece igual y conserva la alineación y
el centrado revisados. A 360 px, el rectángulo de máscara abarca las dos líneas que
ocupa el código y solapa parte de «Folio para soporte» en la imagen; el texto
completo y su ajuste dentro del gutter ya se habían revisado antes de enmascararlo.
