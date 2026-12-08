# UXD-23 — Reportar falla y detalle de ticket

## Alcance implementado

- `maintenance/tickets-screen.tsx`: selector de máquina buscable único; secciones Máquina, Falla y Fotos; ayuda de evidencia junto a la carga; resumen auxiliar a partir de 1280 px y formulario limitado por `--ids-page-reading-width`.
- `maintenance/tickets-page.tsx`: opciones provenientes del contexto autorizado, filtradas por sucursal y máquina activas. Una máquina recibida por URL sólo se preselecciona si pertenece al conjunto ofrecido. Una consulta ausente del selector conserva el estado de error.
- `tickets/detail-screen.tsx`: ficha con ancho adaptable, folio visible, navegación de módulo arriba y un único retorno contextual. El enlace de la orden conserva el origen anidado, el contexto y el identificador para restaurar foco y posición.
- El retorno desde Reportar falla conserva el origen de la lista. Antes de guardar apunta al acceso de creación; después de guardar apunta a la fila del ticket, con alternativa segura al encabezado si la fila no aparece con los filtros vigentes.
- Se conservan la operación transaccional existente, CSRF, contexto de sesión, idempotencia, versión esperada del diagnóstico, archivos privados, bloqueo durante la carga, permisos y protección de cambios sin guardar. No se modifican contratos ni migraciones.

## Inventario del selector reutilizado

`MaintenanceMachineFilter` ya soporta búsqueda sin acentos, selección con flechas y Enter, Escape, selección confirmada independiente del texto, estado de sólo lectura y opción vacía. Sólo se añade la propiedad opcional `clearLabel`, cuyo valor predeterminado sigue siendo «Quitar filtro de máquina».

| Consumidor                               | Variante / verificación                                                                                                                                 |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `maintenance/scheduled-screen.tsx`       | Lista y calendario; selección controlada y contexto de máquina bloqueado. Conserva el texto anterior.                                                   |
| `maintenance/scheduled-screen.test.tsx`  | Pruebas existentes del filtro y de la pantalla, incluidas las interacciones de teclado.                                                                 |
| `maintenance/tickets-screen.tsx`         | Nuevo consumidor: «Quitar máquina»; sólo recibe opciones autorizadas del servidor; queda fijo cuando hay evidencia confirmada o una operación en curso. |
| `maintenance/tickets-screen.stories.tsx` | Crear, matriz de estados, sólo lectura y sin permiso; importa los estilos ya existentes del selector.                                                   |

## Pruebas focalizadas ejecutadas

Comando ejecutado con el Vitest instalado en el repositorio:

```powershell
node node_modules/vitest/vitest.mjs run apps/private-web/src/features/maintenance/tickets-page.test.tsx apps/private-web/src/features/maintenance/tickets-screen.test.tsx apps/private-web/src/features/maintenance/tickets-authorization.test.ts apps/private-web/src/features/maintenance/scheduled-screen.test.tsx apps/private-web/src/features/tickets/detail-screen.test.tsx apps/private-web/src/features/tickets/model.test.ts
```

Resultado: **6 archivos, 40 pruebas aprobadas**. Incluye selección por teclado sin enviar texto como ID, máquina de otra cuenta excluida de la preselección, sucursal activa, ausencia de datos como error, creación con origen conservado, detalle por rol, retorno externo rechazado, origen anidado, fotografía privada, diagnóstico con versión e idempotencia, y autorización BFF vigente.

ESLint focalizado se ejecutó sin errores. Prettier se aplicó a los archivos de este subalcance.

`node node_modules/typescript/bin/tsc -p tsconfig.review.json` finalizó con código 0 después de
ajustar la configuración de movimiento reducido de Playwright a `contextOptions`.

## Corrección detectada por accesibilidad

La primera corrida UI detectó `target-size` en el enlace Mantenimiento de las migas del shell:
en escritorio, su área de 20 px de alto quedaba pegada al nuevo enlace de retorno. El formulario
ahora compone sus propias migas con `Breadcrumbs`, declara `data-page-breadcrumbs="true"` y
reutiliza `ids-detail-layout__crumbs--with-back`, siguiendo UXD-20. La separación proviene de la
cuadrícula existente y en móvil sólo permanece el retorno contextual. No se cambian tokens
globales ni reglas de axe; la confirmación de la repetición oficial se registra en el README
general.

La corrida completa detectó además un desbordamiento interno de 1 px en la tabla de tickets
a 1440 px. La página y las columnas visibles cabían: el folio oculto que forma el nombre
accesible del enlace conservaba una posición absoluta al final del enlace y sobresalía del
contenedor (`clientWidth=1150`, `scrollWidth=1151`). El enlace ahora contiene ese texto mediante
posición relativa y `inset-inline-start: 0`. La columna final reserva el objetivo táctil más
su relleno horizontal local: 60 px para un enlace de 44 px y 8 px a cada lado. Así también
quedan íntegros el contorno de foco de 2 px y su separación de 4 px.

La comprobación de geometría en el navegador del contenedor oficial confirmó
`clientWidth=scrollWidth=1150`, foco efectivo, margen derecho de 8 px y ausencia de
desbordamiento de página. El ajuste sólo afecta a `tickets.css`; conserva el folio accesible,
el chevron y las aserciones existentes en `accessibility/uxd-tickets.spec.ts`. La repetición
oficial y la revisión de las capturas afectadas se registran en el README general.

## Recorridos actualizados para validación UI

- `tests/e2e/maintenance/ticket-photo-flow.ts` utiliza el selector único y espera el `main` visible e hidratado.
- `tests/e2e/maintenance/tickets.spec.ts` cubre ahora 360, 375, 768, 1280, 1440 y 1920 px, conservando evidencia confirmada, reintentos e idempotencia, cambios pendientes, offline y accesibilidad. Se sustituye la espera fija heredada de contraste por movimiento reducido y espera del estado real de la página.
- `tests/e2e/accessibility/uxd-polish.spec.ts` adapta la selección de máquina a búsqueda y opción real.
- `tests/e2e/accessibility/screen-reader-preflight.spec.ts` adapta la selección conservando las comprobaciones de región de error preexistente, nodo montado y foco después del fallo.

La ejecución de UI, las capturas y sus resultados se consolidan en `README.md` de esta entrega. Las pruebas automatizadas no sustituyen una prueba física de dispositivo o lector de pantalla.
