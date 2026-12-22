# UXD-37A · Código postal y ubicación pendiente

[Criterios de Andrés del 17 de diciembre en #128](https://github.com/ice24vending/ICE24OS/issues/128#issuecomment-7796639729)

- En el [alta](../../../tests/visual/__screenshots__/sucursales-alta--normal--movil.png) y la [edición](../../../tests/visual/__screenshots__/sucursales-detalle--edicion--escritorio.png), el código postal admite cinco dígitos o vacío. En la demo de Dueño, busca `01231` para abrir [Cumbres](../../../tests/visual/__screenshots__/sucursales-pendiente--normal--escritorio-amplio.png) con sus máquinas y «Ubicación pendiente».
- La [ficha](../../../tests/visual/__screenshots__/sucursales-detalle--normal--escritorio.png) prioriza máquinas, próximos mantenimientos y contacto. Las coordenadas guardadas reaparecen al abrirla. Sin ellas se pueden asociar solicitudes y máquinas. El alcance por cuenta y sucursal se conserva. La dirección y el código postal permanecen en ICE24.
- La ficha muestra hasta seis decimales sin ceros sobrantes (por ejemplo, `25.7466, -100.4061`). Solo se redondean al crearse las coordenadas ficticias de la demo. Las capturadas conservan su precisión.
- **37B** cubrirá el mapa gratuito con pin manual, su ajuste y persistencia, la caída del proveedor y los mapas por rol con filtros y agrupación. Se mantiene la decisión de no geocodificar. Falta la revisión del Auditor QA ICE24OS antes de fusionar.

## Compatibilidad

En `7e537247`, la web rechaza toda la página del directorio si una sucursal trae ambas coordenadas en `null`. La API anterior también rechaza el nuevo campo. Coordinar ambas versiones y actualizar los clientes antes de guardar ubicaciones pendientes. Los registros anteriores sin código postal siguen siendo válidos. No se necesita migración.

## Verificación

Pasaron las 39 pruebas unitarias dirigidas, las 14 tareas de compilación, la integración en serie (260/260) y 47 recorridos de Playwright. Se probaron 320, 360, 390, 768, 1280, 1440 y 1920 px, teclado, zoom al 200 % y dirección larga. `pnpm check` pasó con 1 863 pruebas. En una ejecución simultánea con Playwright, una prueba de Componentes agotó sus 5 segundos. Al repetir la suite sola pasó completa.

Con `--update-snapshots=all` pasaron 2 698 casos de visual, accesibilidad y mantenimiento. Se conservaron [74 capturas modificadas y 4 nuevas](ubicacion.txt) y se restauraron por ruta [598 variaciones ajenas](restauradas.txt) y [20 capturas de las fases 5 y 6](fases-restauradas.txt).

Con `--update-snapshots=none` pasaron 5 392 casos al primer intento. En la carga del detalle de cuenta de Administración a 1280 px varió la posición del menú lateral. Pasaron el reintento automático y la verificación aislada (2/2). Se mantuvieron su referencia, plazos y tolerancias.
