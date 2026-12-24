# F7-19A · Firma de recepción y dictado

[Issue #164](https://github.com/ice24vending/ICE24OS/issues/164) · Base `7e537247`.
En la demo, entra como Técnico en Mantenimiento → Órdenes → OT-000004 → Ejecutar.
Usa únicamente datos ficticios.

| Criterio                                              | Evidencia                                                                                                                                                                                                                       |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Navegación con cambios sin guardar                    | `deep-links.test.tsx` y `f719.spec.ts` comprueban que las anclas desplazan y enfocan la sección sin mostrar el aviso. Al volver atrás se pide confirmación y se conserva el texto al seguir editando.                           |
| Firma dibujada, nombre y puesto                       | `field-controls.test.tsx`, `f719.spec.ts` y `offline-field-flow.ts` cubren bloqueo, botón primario, toque sin trazo y resumen con hora, imagen y estado. Al volver a firmar sin red sólo se sube el último dibujo.              |
| Confirmación por teclado                              | La prueba usa Tab y Enter. `field-controls.test.tsx` verifica que cambiar nombre o puesto obliga a confirmar de nuevo.                                                                                                          |
| Archivo privado e historial                           | `field-execution.test.ts` y `tests/integration/work-orders.test.ts` cubren referencias completas, SHA-256, cuenta, máquina, permiso, disponibilidad y versiones de cierre y corrección.                                         |
| Trabajo sin red                                       | `offline-field.spec.ts` recarga el borrador cifrado y sincroniza firma y fotos. `conflicts.test.ts` comprueba la combinación sin perder referencias.                                                                            |
| Requisito definido por plantilla y órdenes anteriores | Se conserva la regla de la definición congelada. La integración incluye la firma histórica sólo con nombre.                                                                                                                     |
| Dictado opcional y aviso                              | Los cinco campos admiten dictado es-MX. `f719.spec.ts` revisa el aviso y la escritura simultánea. `field-controls.test.tsx` simula falta de soporte, permiso y red, cancelación y resultados tardíos. No se usó micrófono real. |
| Accesibilidad                                         | Teclado, textos largos, axe, nombres y anuncios accesibles en Playwright. Anchos de 320, 360, 390, 768, 1280, 1440 y 1920 px y zoom CSS al 200 %. Los anuncios se revisan de forma automatizada.                                |
| Dispositivos y revisión                               | Pendientes Android e iPhone reales, lector de pantalla real y Auditor QA ICE24OS antes de fusionar. Actualizar el aviso de privacidad antes de usar datos reales.                                                               |

La demo verifica el SHA-256 del archivo en memoria y descarta los bytes. La API utiliza el almacenamiento privado y la verificación de evidencias existentes.

## Comprobaciones

Pasaron 153 pruebas dirigidas de Vitest, 1,866 de `pnpm check`, 263 de integración y dos grupos de Playwright de 66 y 11 casos. Los grupos comparten pruebas. Compilaron el monorepo y Storybook.

En `ice24-f719` se regeneraron las referencias con `--update-snapshots=all` (2,706 pruebas). Se conservaron [136 imágenes de la entrega](firma.txt) y se restauraron [303 referencias ajenas](restauradas.txt) y [20 archivos de las fases 5 y 6](fases-restauradas.txt) por ruta.

La comparación con `--update-snapshots=none` verificó 2,710 imágenes. De 5,400 pruebas, 5,399 pasaron al primer intento. «Administración ICE24 · Cargando» a 1280 px pasó al reintentar. El menú lateral se desplazó en la primera captura. Su referencia sigue intacta. El diagnóstico posterior pasó los 29 casos al primer intento.
