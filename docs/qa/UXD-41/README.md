# UXD-41 · Tarjetas en celular

[Incidencia y capturas del dueño](https://github.com/ice24vending/ICE24OS/issues/154). Demo con rol Dueño, base `7ef4553`, Playwright 1.62.1 en Linux. Para medir, se fijó el reloj del servidor y el navegador al 17 de diciembre de 2026 y se volvió a abrir la lista con la caché activa. No se probó en un iPhone real.

## Alturas en píxeles CSS

En WebKit 26.5, una celda alineada por línea base con otra cuadrícula dentro podía reservar 286 px para el enlace o 294 px para el aviso. Alinear solo los hijos dejaba la fila alta. Una columna flexible en móvil eliminó el espacio sobrante. El fallo fue intermitente y podía desaparecer al capturar la pantalla.

En cada caso el contenedor (`.maintenance-due` o `.work-order-deadline`), `.ids-table__value` y la celda midieron lo mismo. Se indica la altura inicial observada y la final. La tarjeta corresponde a la fila completa, redondeada.

| Motor y ancho           | Vencimiento de actividad | Tarjeta   | Fecha límite de OT-000001 | Tarjeta   |
| ----------------------- | ------------------------ | --------- | ------------------------- | --------- |
| Chromium 151, 360 y 390 | 66 → 66                  | 342 → 342 | 88 → 88                   | 410 → 385 |
| WebKit, 360             | 308 → 66                 | 585 → 343 | 88 → 88                   | 410 → 385 |
| WebKit, 390             | 308 → 66                 | 585 → 343 | 78 → 78                   | 400 → 375 |
| WebKit, 402             | 308 → 66                 | 585 → 343 | 340 → 78                  | 662 → 375 |

En otra carga a 390 px, WebKit también llegó a 340 px en la fecha límite. En la versión final, la fecha de actividad ocupa 22 px y «Ver frecuencia» 44 px contiguos. El aviso ocupa 32 o 42 px según los renglones. Solo las etiquetas de vencimiento de órdenes en móvil ajustan su ancho al contenido. Estado y prioridad conservan las medidas de [#127](https://github.com/ice24vending/ICE24OS/issues/127).

## Comprobaciones

- En tarjetas, `Table` volvía a mostrar los encabezados flexibles. Ocupaban 232 px en Máquinas y 232 o 172 px en Sucursales a 360 y 390 px. «Ordenar por» y la dirección ocupan 74 px en ambas vistas de tarjetas. Se verificaron teclado, nombres accesibles, orden en la URL, recarga y regreso desde la ficha.
- Se revisaron Actividades, Órdenes, Máquinas, Sucursales, Calendario y Frecuencias y alertas. Chromium cubrió 320, 360, 390, 402, 768, 1280, 1440 y 1920 px, WebKit los cuatro anchos de celular. Se comprobaron textos largos y zoom al 200 %.
- Se contrastaron las capturas del dueño con las referencias móviles de [Máquinas](../../../tests/visual/__screenshots__/maquinas--normal--movil.png), [Sucursales](../../../tests/visual/__screenshots__/sucursales--normal--movil.png), [Actividades](../../../tests/visual/__screenshots__/maintenance-overdue--normal--movil.png), [Órdenes](../../../tests/visual/__screenshots__/ui-wo-01--dueno--movil.png) y [Calendario](../../../tests/visual/__screenshots__/machine-record-calendar--normal--movil.png). En Chromium, Actividades, Calendario y [Frecuencias y alertas](../../../tests/visual/__screenshots__/machine-record-frequencies--normal--movil.png) conservaron sus referencias. La tabla de escritorio no cambió.
- Se conservaron [79 capturas](movil.txt) y se restauraron [507 ajenas al cambio](restauradas.txt) y [20 evidencias de integración](fases-restauradas.txt). Pasaron las 259 pruebas de integración y las 5 240 de Playwright con `--update-snapshots=none`. Durante la regeneración, dos casos necesitaron el reintento configurado.
- Queda pendiente la revisión del Auditor QA en GitHub antes de fusionar, según [#143](https://github.com/ice24vending/ICE24OS/issues/143).
