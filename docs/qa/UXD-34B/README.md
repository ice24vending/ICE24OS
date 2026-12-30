# UXD-34 B · Transferencias enviadas

Base inicial `0e98a248`. Se revisaron el [#125](https://github.com/ice24vending/ICE24OS/issues/125) y sus dos imágenes. Los criterios de Auditoría se documentaron en [UXD-34 A](../UXD-34/README.md).

## Criterios y demo

- **Lista.** Como Dueño, abre Configuración de cuenta → Transferencias (`/account?pestana=transferencias`). En curso muestra dos envíos e Historial tres. Comprueba folio, máquina, «Otra cuenta», estado, solicitud descendente y siguiente acción. La búsqueda y los contadores cubren los 200 envíos más recientes como máximo. Se avisa al llegar al límite.
- **Detalle e historial.** En Historial busca `0003` (folio y código de otra máquina) y luego `TRF-PN-0003`. Abre el detalle con Enter, recarga y vuelve con Escape o Atrás. Se conservan búsqueda, vista y foco. El panel enlaza cada evento visible en Auditoría. Si no hay permiso o falla la consulta, conserva los datos propios y lo explica. Un folio fuera de la lista de la cuenta muestra «No encontrada».
- **Permisos y transiciones.** Cancela `TRF-PN-0001` desde la lista o el panel con motivo y confirmación. Verifica el foco en Historial y el evento con ese motivo. La demo simula la cancelación en memoria por sesión y cuenta. Usa una sesión nueva para repetir. Solo lectura no ofrece cancelación. [Unitarias](../../../apps/private-web/src/features/equipment/transfers-table.test.tsx) y [demo](../../../apps/private-web/src/server/demo/api.test.ts) cubren permisos, segundo factor, versión e idempotencia.
- **Pendiente.** Recibidas requiere decisión de Calixto sobre autorización y datos visibles para la cuenta destino. Sin cambios de API, permisos, contratos ni migraciones. La etiqueta genérica de eventos no catalogados en la propia pantalla de Auditoría queda fuera de esta parte.

## Validación local

### Con main en f0028485 y el buscador de a173eec7

- El lockfile coincide con main. La instalación congelada pasó. `pnpm check` con `VITEST_MAX_WORKERS=2` pasó 1 920/1 920 pruebas en 234 archivos. El build sin caché con `ICE24_STORAGE_ORIGIN=http://127.0.0.1:54329` pasó 14/14 tareas.
- Integración con `ICE24_BROWSER_TESTS=1` y Chrome instalado, 283/283 en 24 archivos. Se restauraron por ruta 14 imágenes de fase 5 y seis de fase 6.
- Comparación inicial con Playwright 1.62.1 oficial, 422/446. Pasaron 234/234 de accesibilidad y teclado y 188/212 visuales. Las 24 diferencias persistieron tras un reintento automático por caso. Todas corresponden a la alineación del buscador y el ejemplo «Ej. TRF-PN-0001 o Juárez».
- La actualización dirigida pasó 42/42 (18 de accesibilidad y 24 visuales). Se revisaron las 24 imágenes de lista normal, cuenta en modo lectura, lista vacía, Auditor, historial y detalle a 375, 768, 1280 y 1440 px. En la captura de página completa de 375 px de la lista normal, la barra fija de la demo cubre parte del buscador, como en la referencia anterior.
- Comparación final sin actualizar referencias en Configuración de cuenta, Transferencias y Auditoría, 446/446 sin reintentos. Pasaron 212 visuales y 234 de accesibilidad y teclado, incluidos los 10 de UXD-34B. La suite visual completa queda para CI.

### Validación inicial

- `pnpm check` con `VITEST_MAX_WORKERS=2` pasó 1895/1895 pruebas en 232 archivos. Build con `ICE24_STORAGE_ORIGIN=http://127.0.0.1:54329` pasó 14/14 tareas. Integración completa en serie con `ICE24_BROWSER_TESTS=1`, configuración temporal y Chrome instalado pasó 265/265 en 24 archivos (847,96 s). Se restauraron por ruta [20 imágenes](restauradas.txt) de fases 5 y 6.
- [Playwright y axe](../../../tests/e2e/accessibility/uxd-34b-transferencias.spec.ts) en [Noble 1.62.1](../phase-6/ui-quality.md) pasaron 10/10 sin reintentos a 320, 360, 375, 640 (1280 al 200 % efectivo), 768, 1280, 1440 y 1920 px. El piloto inicial detectó una expectativa incorrecta de búsqueda, desbordamiento a 1280 y esperas de carga. Se corrigieron el caso y el espacio entre columnas.
- [36 capturas](capturas.txt) revisadas, 28 actualizadas y ocho nuevas de historial y detalle. Generación con 33 directas y tres tras reintento. Solo se regeneró Transferencias. Se cotejaron las 36 y los 12 archivos de código y pruebas por SHA-256.
- Comparación dirigida con referencias fijas de Configuración de cuenta y Auditoría, accesibilidad y teclado. Pasaron 212/212 visuales y 209/211 de accesibilidad (cinco tras reintento). Dos esperas de carga en Componentes y frecuencias a 1440 px, error y sin conexión, pasaron 2/2 al repetir con un proceso. Sin cambiar plazos ni tolerancias. La suite visual completa queda para CI.
