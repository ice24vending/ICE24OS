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

[Captura de la comprobación manual con Liberty](liberty.png). Chrome contactó a OpenFreeMap solo después del clic, sin cookies ni referrer en la primera petición. El servicio no garantiza disponibilidad. La IP y la zona visible quedan expuestas al proveedor y potencialmente a su red de distribución. Las pruebas automáticas [interceptan el origen](../../../tests/visual/branch-map.ts) con datos locales.

## Red y CSP

La única ampliación es `https://tiles.openfreemap.org` en `connect-src` para el estilo, los mosaicos, las fuentes y los iconos. Sin ese origen Chrome bloqueó el estilo y apareció «Reintentar». El worker se sirve desde el mismo sitio bajo la política existente. No se añadió `blob:`, evaluación dinámica ni comodines. El service worker descarta las solicitudes de otros orígenes.

Fuera de la demo solo `ICE24_BRANCH_MAPS=1` al compilar habilita el botón y el permiso. El build apagado omitió el origen. En Chrome con el build activo, antes del clic se descargaron **0 B del motor, su CSS y su worker**. Después se descargaron 265 495 B de JavaScript, 10 118 B de CSS y 145 270 B del worker. En total **420 883 B** de cuerpos codificados y **422 083 B** transferidos según Resource Timing. Sin contar el proveedor. Los cuatro archivos suman 1 573 474 B sin comprimir.

La prueba temporal en Chrome usó el alta autenticada de la integración con estilo local y escuchó `securitypolicyviolation` desde el inicio. Abrir el mapa añadió cero violaciones. Antes del clic ya se registraba una de `script-src` por la comprobación de Zod con `Function("")`. Se mantuvo el bloqueo. Al retirar solo el origen del mapa de la respuesta de prueba, se registró además `connect-src` para Liberty.

## Verificación local

- `pnpm check` pasó con 1 890 pruebas en 233 archivos y `VITEST_MAX_WORKERS=2`. La primera ejecución tuvo ocho tiempos de espera en otras áreas y una aserción prematura del nuevo test. Se esperó la sincronización del pin sin cambiar plazos ni tolerancias.
- Build de la web apagado y `pnpm build --force` activado con `ICE24_STORAGE_ORIGIN=http://127.0.0.1:54329` correctos (14/14 tareas). Integración con `ICE24_BROWSER_TESTS=1` y Chrome instalado, 265/265 en 24 archivos. Se restauraron las 20 imágenes de fases 5 y 6 por ruta.
- Contenedor oficial de Playwright 1.62.1. Prueba inicial 33/33 y generación 80/80. Se revisaron las capturas y se restauraron 21 variaciones ajenas de carga, fallo, desconexión o acceso.
- UI dirigida con comparación de referencias. Antes del reinicio pasaron 167 casos. De los 149 restantes pasaron 144 y fallaron cinco por la nueva altura de la ficha en UXD-14. Tras revisar y actualizar esas cinco referencias, pasaron 5/5 sin actualizar capturas. En conjunto, 316 casos aprobados. Se conservaron 37 referencias modificadas y 16 nuevas.
- Comprobación adicional de CSP y peso con Chrome. El primer intento desde una copia temporal no encontró el SQL de soporte. Tras corregir la ruta pasaron los 22 casos en cada una de tres ejecuciones con instrumentación de red.
