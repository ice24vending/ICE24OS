# UXD-24 · Avisos, Auditoría y Archivos

Entrega en `claude/uxd-24-avisos-auditoria-archivos`, desde `main` (`ac5cbb87`). Sin cambios de
API, permisos, cuarentena, antivirus ni migraciones. Todos los datos de las capturas son ficticios.

## Resultado

- **Avisos.** Desde 1280 px el detalle abre en un panel de consulta con «Abrir página» y «Cerrar
  detalle»; la lista sigue utilizable, incluso mientras se registra otra lectura. Por debajo se abre
  la página propia. Escape cierra y devuelve el foco a la fila. Los filtros son una elección única
  y sólo muestran los totales que entrega la API.
- **Auditoría.** Primero qué ocurrió, quién, cuándo, origen y resultado; después Antes/Después. La
  conexión aclara que no indica una ubicación. Los nombres salen del alcance ya autorizado; si no se
  conoce uno, dice «Nombre no disponible». «Identificadores técnicos» va plegado, con valores
  exactos y botón para copiar. El ámbito global se lee en UTC.
- **Archivos.** Primero la lista. «Subir archivo» abre una tarea modal y «Ver detalles» un panel de
  consulta; sólo hay un panel a la vez.
  - El archivo elegido se conserva al cerrar y activa la protección de cambios sin guardar.
  - Mientras se autoriza, sube o confirma, el panel no se puede cerrar y explica el motivo. Después
    se puede cerrar sin esperar el antivirus.
  - El resultado de consultar o descargar aparece junto a su archivo.
  - «Consultar estado» sale en la lista sólo si el estado puede cambiar; en el panel, siempre.
  - Si la confirmación se queda sin respuesta, el archivo figura «Pendiente de carga», no
    «Rechazado». Este cambio también alcanza a tickets y órdenes, que conservan su interfaz.
  - Con el panel abierto y poco ancho, la lista oculta «Vinculado a» y «Estado».
- **Demostración.** Subir, descargar y configurar la aplicación autenticadora dicen «No disponible
  en la demostración». Los permisos denegados y los errores simulados conservan su mensaje.

La verificación en dos pasos tiene implementación y evidencia local; no está verificada en
producción.

## Validación

- `pnpm check`: aprobado, 1715 pruebas unitarias.
- Compilación: aprobada. Storybook se compila dentro de cada corrida de UI.
- Integración con navegador: 249 de 250 aprobadas. La restante esperaba que el primer Tab fuera
  «Saltar al contenido», pero un enlace directo lleva el foco al archivo pedido. Se ajustó la prueba
  y su archivo completo aprobó (13).
- UI completa en el contenedor oficial: 4776 casos aprobados y 14 fallas. Diez eran capturas de
  UXD-14 con la pantalla anterior, tres una prueba que buscaba el formulario siempre visible y una
  captura tomada antes de que llegara el mensaje. Corregidas; los casos afectados aprobaron al
  repetirlos dos veces (146). La suite completa no se repitió después.
- Los recorridos cubren teclado, foco, zoom al 200 %, nombres largos, desborde y reglas axe a 360,
  768, 1280 y 1920 px en Archivos, y de 375 a 1920 px en Avisos.
- Capturas revisadas por muestra, no una por una.

## Capturas

En `tests/visual/__screenshots__/`: `avisos-panel--normal--*`, `auditoria-detalle--normal--*`,
`auditoria-detalle--identificadores--*`, `archivos--subir--*`, `archivos--detalle--*`,
`archivos--descarga--*` y `segundo-factor--normal--*`.

## Pendiente

- Recorrido con lector de pantalla real: no se hizo en esta entrega.
