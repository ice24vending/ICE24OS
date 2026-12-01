# Pruebas dirigidas de revisión

Ejecutar desde la raíz, con servidor demo en localhost:3200 y el reloj indicado en el informe:

```powershell
node --import tsx docs/qa/revision-jefes-2026-12/pruebas/revision-periodo.ts
node --import tsx docs/qa/revision-jefes-2026-12/pruebas/revision-focus.ts
node --import tsx docs/qa/revision-jefes-2026-12/pruebas/revision-keyboard.ts
node --import tsx docs/qa/revision-jefes-2026-12/pruebas/revision-skip.ts
node --import tsx docs/qa/revision-jefes-2026-12/pruebas/revision-avisos-live.ts
node --import tsx docs/qa/revision-jefes-2026-12/pruebas/revision-layout-live.ts
node --import tsx docs/qa/revision-jefes-2026-12/pruebas/revision-tablas.ts
node --import tsx docs/qa/revision-jefes-2026-12/pruebas/revision-scroll.ts
```

`revision-tablas` debe preceder a `revision-scroll`: el primero conserva el foco inicialmente recortado; el segundo guarda esa evidencia con su nombre definitivo y captura el desplazamiento con flechas. Estos auxiliares escriben únicamente capturas/mediciones del informe y realizan interacciones de consulta en datos ficticios. No están incorporados al gate de pruebas ni alteran baselines del producto.

Los viewports dirigidos pueden tener altura 900; los anchos y medidas exactas están en los JSON. Los PNG generales conservan las dimensiones de la matriz del informe. `PLAYWRIGHT_BROWSERS_PATH` puede ser necesario si los navegadores están instalados en otra ubicación.
