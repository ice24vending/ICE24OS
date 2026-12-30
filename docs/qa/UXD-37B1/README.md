# UXD-37B1 · Pin manual de Sucursales

[Acuerdo de Dirección en #128](https://github.com/ice24vending/ICE24OS/issues/128) · [ADR-019](../../decisions/adr-019-integrations.md)

| Criterio                     | Evidencia                                                                                                                                                                                                                                                                                                           |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dirección y código postal    | [UXD-37A](../UXD-37A/README.md) sigue vigente. Sin búsqueda, geocodificación ni acceso al GPS.                                                                                                                                                                                                                      |
| Alta y edición               | [México sin pin](../../../tests/visual/__screenshots__/sucursales-alta--mapa--movil.png) y [pin provisional](../../../tests/visual/__screenshots__/sucursales-detalle--mapa-edicion--escritorio.png). Clic, toque, arrastre o botón central. Confirmar escribe seis decimales. Guardar es independiente.            |
| Precisión y conflictos       | [Pruebas del formulario](../../../apps/private-web/src/features/branches/branch-map.test.tsx) y [conflicto](../../../tests/visual/__screenshots__/sucursales-detalle--conflicto--movil.png). Abrir no redondea. Guardar con pin provisional pide confirmarlo o cancelarlo.                                          |
| Sin pin o sin servicio       | Cumbres conserva sus máquinas en [estado pendiente](../../../tests/visual/__screenshots__/sucursales-pendiente--normal--movil.png). [Reintentar](../../../tests/visual/__screenshots__/sucursales-alta--mapa-error--movil.png) permite recuperar el mapa. Sigue disponible la captura manual si falla el proveedor. |
| Persistencia y accesibilidad | [Playwright y axe](../../../tests/e2e/accessibility/uxd-branch-map.spec.ts) a 320, 375, 768, 1280 y 1920 px con teclado y zoom al 200 %. Guardar, recargar y consultar el pin fijo. Flechas para moverlo, Re Pág y Av Pág para ajustar el paso. Los anuncios se calculan localmente.                                |
| Pendiente                    | Mapas por rol, filtros, agrupación y menú en UXD-37B2. Revisión del Auditor QA, suite visual completa en CI y aprobación del aviso de privacidad antes de usar datos reales.                                                                                                                                        |

## Demo local

En PowerShell desde `apps/private-web`, ejecutar `$env:ICE24_DEMO_MODE='1'` y después `pnpm exec next dev -p 3400`. Entrar en `/?demo=1` como Dueño. Editar Cumbres, mostrar el mapa, colocar el pin, elegir «Usar esta ubicación» y «Guardar cambios». Recargar y mostrar el mapa. Probar también «Quitar ubicación». Centro Monterrey ya tiene un punto ficticio.

### Rueda y mapa ampliado

1. En Centro Monterrey, elige «Mostrar mapa». La rueda desplaza la página. Usa Ctrl y la rueda (⌘ en Mac) para acercar o alejar. En pantalla táctil, mueve el mapa con dos dedos.
2. Elige «Ampliar mapa» en [detalle](../../../tests/visual/__screenshots__/sucursales-detalle--mapa-ampliado--escritorio.png), alta o [edición](../../../tests/visual/__screenshots__/sucursales-detalle--mapa-edicion-ampliado--movil.png). Gira la rueda sobre un punto fuera del centro. En celular, arrastra con un dedo y pellizca para cambiar el zoom.
3. En edición, escribe una nota y mueve el pin con las flechas. Pulsa Esc o «Cerrar». Revisa el foco en «Ampliar mapa», la nota y el punto provisional. «Guardar cambios» pide resolver el pin. Vuelve a ampliar y prueba «Cancelar pin» para recuperar el confirmado o «Usar esta ubicación» para confirmarlo sin salir del mapa.

[Vista de página con Liberty](liberty.png) y [vista ampliada tras usar la rueda](liberty-ampliado.png). En la comprobación con datos ficticios, Chrome contactó a OpenFreeMap solo después del clic, sin cookies ni referrer en la primera petición. Esc devolvió el foco a «Ampliar mapa». El servicio no garantiza disponibilidad. La IP y la zona visible quedan expuestas al proveedor y potencialmente a su red de distribución. Las pruebas automáticas [interceptan el origen](../../../tests/visual/branch-map.ts) con datos locales.

## Red y CSP

`tiles.openfreemap.org` responde a través de Cloudflare, que también puede recibir la IP. Las respuestas incluyen encabezados para reportar errores de red (NEL) a Cloudflare. El aviso de privacidad debe mencionar a Cloudflare y estos reportes. Sigue pendiente la aprobación de Dirección y Legal antes de usar el mapa con personas reales.

La única ampliación es `https://tiles.openfreemap.org` en `connect-src` para el estilo, los mosaicos, las fuentes y los iconos. Sin ese origen Chrome bloqueó el estilo y apareció «Reintentar». El worker se sirve desde el mismo sitio bajo la política existente. No se añadió `blob:`, evaluación dinámica ni comodines. El service worker descarta las solicitudes de otros orígenes.

Fuera de la demo solo `ICE24_BRANCH_MAPS=1` al compilar habilita el botón y el permiso. El build apagado omitió el origen. En la medición inicial con Chrome y el build activo, antes del clic se descargaron **0 B del motor, su CSS y su worker**. Después se descargaron 265 495 B de JavaScript, 10 118 B de CSS y 145 270 B del worker. En total **420 883 B** de cuerpos codificados y **422 083 B** transferidos según Resource Timing. Sin contar el proveedor. Los cuatro archivos suman 1 573 474 B sin comprimir. La ampliación traslada el mismo mapa al diálogo, sin crear otro motor ni cambiar la CSP.

La prueba temporal en Chrome usó el alta autenticada de la integración con estilo local y escuchó `securitypolicyviolation` desde el inicio. Abrir el mapa añadió cero violaciones. Antes del clic ya se registraba una de `script-src` por la comprobación de Zod con `Function("")`. Se mantuvo el bloqueo. Al retirar solo el origen del mapa de la respuesta de prueba, se registró además `connect-src` para Liberty.

## Validación con main en f0028485

- El lockfile regenerado con pnpm añade 184 líneas y elimina cero frente a main. Solo incorpora MapLibre GL JS 6.23.1 y sus dependencias. Pasó la instalación congelada.
- `pnpm check` con `VITEST_MAX_WORKERS=2` pasó 1 926/1 926 pruebas en 235 archivos. Con `ICE24_STORAGE_ORIGIN=http://127.0.0.1:54329`, ambos builds sin caché pasaron 14/14 tareas cada uno. El origen del mapa solo apareció en la CSP con `ICE24_BRANCH_MAPS=1`.
- Integración con `ICE24_BROWSER_TESTS=1` y Chrome instalado, 283/283 en 24 archivos. Se restauraron por ruta 14 capturas de fase 5 y seis de fase 6.
- Playwright 1.62.1 oficial con el proveedor interceptado, 332/332 (188 de accesibilidad y teclado y 144 visuales). La comparación final del mapa y el detalle pasó 33/33. Ninguna ejecución actualizó referencias. La suite visual completa queda para CI.

## Instrucciones y botones del mapa

En Cumbres, comprueba en la página y en «Ampliar mapa» que la instrucción aparece arriba. Sin pin se destaca «Colocar pin en el centro». Al moverlo, solo «Usar esta ubicación». Al confirmar, ninguno. En detalle el pin es fijo y se omite la instrucción. Re Pág y Av Pág actualizan la distancia junto a «Flechas». El lector de pantalla recibe solo el aviso de cambio o movimiento.

- Las 16 unitarias del mapa cubren también la laptop táctil con puntero fino. Chrome con eventos simulados y estilo local confirmó el desplazamiento con dos dedos en página y uno en grande, el pellizco en ambos modos, los eventos de trackpad y ⌘ con rueda al emular Mac. Queda pendiente la prueba en hardware físico.
- Playwright oficial con OpenFreeMap interceptado pasó 20/20 al renovar referencias y 332/332 al comparar (188 de accesibilidad y teclado, 144 visuales). Incluye los seis tamaños con axe y zoom al 200 % y los cinco de UXD-14 del detalle. Se revisaron las 20 referencias y ambas capturas de Liberty.
- `pnpm check` pasó con 1 901 pruebas en 233 archivos. Con `ICE24_STORAGE_ORIGIN=http://127.0.0.1:54329` pasaron el build web apagado y el activo con `pnpm build --force` (14/14).

- Integración con `ICE24_BROWSER_TESTS=1` y Chrome instalado, 265/265 en 24 archivos. Se restauraron por ruta 14 capturas de fase 5 y seis de fase 6. La suite visual completa queda para CI.

## Verificación de la ampliación

- En el contenedor oficial de Playwright 1.62.1, el primer intento de generación pasó 20 de 24 casos. Los cuatro del alta sin pin esperaban el selector anterior. Tras corregirlo y restaurar por ruta las cuatro imágenes del fallo del proveedor, pasaron 23/23 (20 capturas del mapa y tres pruebas de interacción). Se revisaron 12 referencias actualizadas y ocho nuevas. Las capturas de página completa incluyen el contenido inerte por debajo del alto de la ventana.
- La comparación dirigida pasó 332/332 sin actualizar referencias (188 de accesibilidad y teclado, 144 visuales). Incluye los cinco tamaños de UXD-14 del detalle. Playwright y axe cubren alta, edición, detalle y fallo a 320, 375, 768, 1280 y 1920 px y en horizontal táctil de 667 × 375, con zoom al 200 %. Se comprobó el desplazamiento con rueda, el zoom hacia el cursor, el regreso del foco y la posición del pin al cerrar.
- `pnpm check` pasó con 1 894 pruebas en 233 archivos y `VITEST_MAX_WORKERS=2`. Las nueve pruebas del mapa incluyen conservación del borrador y del formulario, precisión, confirmación, cancelación, cambio de permisos, liberación y reintento dentro del diálogo.
- Con `ICE24_STORAGE_ORIGIN=http://127.0.0.1:54329` pasaron el build web apagado y `pnpm build --force` activo (14/14). El origen de OpenFreeMap solo apareció en la CSP activa.

- Integración completa con `ICE24_BROWSER_TESTS=1` y Chrome instalado, 265/265 en 24 archivos. Se restauraron por ruta 14 capturas de fase 5 y seis de fase 6. La suite visual completa queda para CI. Falta comprobar los gestos en hardware táctil y el atajo en un Mac físico.

## Verificación inicial

- `pnpm check` pasó con 1 890 pruebas en 233 archivos y `VITEST_MAX_WORKERS=2`. La primera ejecución tuvo ocho tiempos de espera en otras áreas y una aserción prematura del nuevo test. Se esperó la sincronización del pin sin cambiar plazos ni tolerancias.
- Build de la web apagado y `pnpm build --force` activado con `ICE24_STORAGE_ORIGIN=http://127.0.0.1:54329` correctos (14/14 tareas). Integración con `ICE24_BROWSER_TESTS=1` y Chrome instalado, 265/265 en 24 archivos. Se restauraron las 20 imágenes de fases 5 y 6 por ruta.
- Contenedor oficial de Playwright 1.62.1. Prueba inicial 33/33 y generación 80/80. Se revisaron las capturas y se restauraron 21 variaciones ajenas de carga, fallo, desconexión o acceso.
- UI dirigida con comparación de referencias. Antes del reinicio pasaron 167 casos. De los 149 restantes pasaron 144 y fallaron cinco por la nueva altura de la ficha en UXD-14. Tras revisar y actualizar esas cinco referencias, pasaron 5/5 sin actualizar capturas. En conjunto, 316 casos aprobados. Se conservaron 37 referencias modificadas y 16 nuevas.
- Comprobación adicional de CSP y peso con Chrome. El primer intento desde una copia temporal no encontró el SQL de soporte. Tras corregir la ruta pasaron los 22 casos en cada una de tres ejecuciones con instrumentación de red.
