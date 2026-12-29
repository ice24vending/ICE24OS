# UXD-42 · Menú lateral y detalle del ticket

Demo con datos ficticios sobre `7e537247`. Pruebas en Linux con la imagen oficial de Playwright `v1.62.1-noble`.

## Menú

A 1280 × 720 px, con todos los grupos abiertos, la zona desplazable termina en el borde derecho del menú (224 px, antes 212 px). En Chromium 151 con barras nativas visibles, la barra pasó de 15 a 10 px. El pulgar usa `--color-text-inverse-muted` sobre `--color-surface-brand`. WebKit 26.5 reconoce ambos estilos y superpone la barra.

En ambos motores se mantuvieron las coordenadas horizontales de los iconos, los textos y la marca activa. El menú contraído mide 72 px. Los diálogos de menú a 375 y 768 px usan otro contenedor. Ninguno presentó desplazamiento horizontal.

## Ticket

«Ver orden de trabajo» aparece una sola vez en la cabecera si hay orden y permiso de consulta. La tarjeta conserva el técnico y el folio. Sin orden se mantienen las condiciones de «Asignar técnico». En [celular](../../../tests/visual/__screenshots__/ticket-with-order--normal--movil.png) el enlace ocupa el ancho disponible y mide 44 px de alto. En [escritorio](../../../tests/visual/__screenshots__/ticket-with-order--normal--escritorio.png) queda arriba a la derecha.

## Pruebas

- Pasaron las 149 pruebas unitarias de tickets y navegación, incluidas las de permisos, solo lectura, desconexión con datos cargados y origen anidado.
- Pasaron las 69 pruebas dirigidas de Playwright, incluidos los tres casos de UXD-42. Tab recorrió el menú completo y al volver de la orden el enlace recuperó el foco a 375 y 1280 px.
- Pasó `pnpm check` con 1857 pruebas en 229 archivos.
- Con `--update-snapshots=all` pasaron 2697 pruebas al primer intento y una en el reintento configurado por un cierre de Chromium en «Actividades de mantenimiento». De 2702 imágenes, se revisaron y conservaron cuatro nuevas del ticket con orden y se restauraron por ruta 568 variaciones ajenas. La barra nativa se verificó por separado porque el navegador de las capturas la oculta.
- Con `--update-snapshots=none` pasaron 5387 pruebas al primer intento y una tras el reintento por `document-title` en el tablero de órdenes a 375 px. Las cuatro referencias del ticket coincidieron. No hubo cambios en las evidencias de las fases 5 y 6.
