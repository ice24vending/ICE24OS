# UXD-36A · Componentes de la máquina

La ficha separa ícono, nombre, modelo, procedencia, instalación y estado. El ícono decorativo
lleva la etiqueta de su familia de UXD-27. Todas las familias usan el fondo neutro existente
`--color-surface-subtle` porque no hay tokens por familia. El catálogo no ofrece miniaturas.

«Ver detalle» reúne garantía, descripción, actividad propia e historial por `componentCatalogId`.
Las versiones privadas de un propietario anterior se pueden consultar sin editar ni revelar
datos del catálogo. Las acciones mantienen el nombre accesible del componente y sus confirmaciones.

## Verificación

- Pasaron 62 pruebas de equipo en 10 archivos y las 10 de `machine-components.test.ts`.
  La prueba de integración existente activa la máquina con modelo y plantilla, y comprueba los
  dos componentes base activos con origen `TEMPLATE_DEFAULT` en la misma transacción.
- `pnpm check` pasó con 1857 pruebas en 229 archivos. Pasaron 45 casos dirigidos de Playwright.
- El recorrido de la demo comprobó las familias Compresor y Lámpara, las procedencias ICE24 y
  Propio, las dos versiones de Lámpara UV y el retorno del foco al cerrar el detalle.
  La tabla no tuvo desplazamiento horizontal a 360, 375, 768, 1280, 1440 ni 1920 px.
- En `mcr.microsoft.com/playwright:v1.62.1-noble` pasaron 2694 casos con `--update-snapshots=all`.
  De 2698 imágenes se conservaron 24 de `machine-record-components` y se restauraron 380
  diferencias ajenas por ruta. Los estados normal, administrador, lectura, solo lectura, técnico y
  vacío cambiaron a 375, 768, 1280 y 1440 px. El estado vacío deja de mostrar el historial global.
- Con `--update-snapshots=none` pasaron los 5375 casos, incluidos los 36 visuales de la pestaña.
  `git status` no mostró cambios en las evidencias de las fases 5 y 6.
