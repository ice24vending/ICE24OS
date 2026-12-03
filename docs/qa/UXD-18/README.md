# UXD-18 · Avisos

Rama `codex/uxd-18-avisos`, desde `main` actualizado en
`a10cf932eb188eaffa14e9db82d53d1efd5afac4`: UXD-16 (#98), UXD-15 (#99) y UXD-17 (#100)
ya integrados. Alcance: el cuarto prompt aprobado, «Avisos con jerarquía, selección y fechas
comprensibles». No se modifican Mantenimiento ni los pasos posteriores.

## Resultado

Antes, las tarjetas de resumen y los filtros repartían la navegación de Avisos; el detalle por
ruta registraba lectura al montar y sus fechas usaban UTC. Ahora hay una sola barra de filtros,
una lista compacta y un detalle con acciones explícitas, fechas de la cuenta y selección visible.

- Marco `PageWidth` y `PageHeader` de UXD-15, con título, zona de la cuenta y actualización.
- Un solo grupo de seis filtros. `Críticas sin enterado` conserva `pinned=true`; sigue siendo
  distinto de prioridad crítica y de no enteradas. Sólo se muestran conteos del resumen autorizado.
- Lista compacta con prioridad, lectura, título/máquina, descripción y fecha. En «Todas» las fijadas
  aparecen primero sin duplicados. Cada filtro muestra únicamente su conjunto.
- Desde 1280 px, selección con borde, texto «Seleccionado», `aria-current` y enlace al panel.
  El detalle inicial queda vacío. En móvil/tableta se usa la ruta; filtro y cursor de la página
  origen acompañan al detalle y el regreso restaura el foco de la fila.
- Acciones en el detalle, con prioridad según el estado. Leer, marcar enterado, atender y resolver
  conservan sus transiciones, versión, idempotencia y condiciones. Resolver es la acción principal
  cuando ya no corresponde Atender.
- Montar, refrescar, filtrar, enfocar o cambiar ancho no registra lectura. El clic explícito en
  «Ver detalle» solicita lectura; una URL directa ofrece «Marcar leída». Sólo se refleja una
  transición confirmada por el servidor. Un fallo de recarga mantiene el estado confirmado y
  ofrece reintentar la consulta. Si la recarga devuelve una versión posterior, ésta prevalece.
  Una denegación retira el contenido privado del detalle y cualquier anuncio de confirmación.
- Los tipos se muestran en español; tipos nuevos desconocidos usan «Aviso de la cuenta».
  Fecha absoluta y relativa comparten el instante del servidor durante hidratación. Las fechas
  locales conservan `<time dateTime>` UTC y muestran la zona de la cuenta.

## Contrato, seguridad y rendimiento

`GET notifications/summary` agrega `timeZone?: string | null`. La API nueva siempre envía una zona
IANA válida o `null`; el campo opcional permite convivir con una API anterior. La consulta se limita
a `scope.accountId`, con el permiso existente `notifications.read`. No abre el directorio ni requiere
`equipment.read`. Se probaron dos cuentas y un rol acotado. No hay endpoint, permiso o migración nuevos.

Si falta zona no se inventa CDMX ni se sustituye silenciosamente por UTC: se muestra «Zona horaria
no disponible». Las tarjetas compartidas de Resumen reciben la misma zona. La campana conserva
su contrato de conteos y su navegación. La densidad de la lista se limita a Avisos; Resumen
conserva sus márgenes y separación anteriores.

Se conserva la paginación de veinte elementos. Actualizar vuelve a consultar las páginas cargadas;
un número de solicitud impide que respuestas antiguas reemplacen filtros más recientes. El polling
se suspende mientras se carga una página o ejecuta una transición. Un aviso seleccionado que dejó
el filtro se consulta por su ID autorizado. Las fechas de detalle/Resumen añaden una consulta al
resumen de notificaciones, sin acceso al directorio completo.

## Archivos principales

- [Centro](../../../apps/private-web/src/features/notifications/center.tsx),
  [detalle](../../../apps/private-web/src/features/notifications/detail-screen.tsx),
  [filtros y retorno](../../../apps/private-web/src/features/notifications/filters.ts) y
  [estilos](../../../apps/private-web/src/features/notifications/notifications.css).
- [Fechas](../../../apps/private-web/src/features/shared/operational-time.ts),
  [tipos](../../../apps/private-web/src/features/notifications/notification-labels.ts) y
  [carga de zona](../../../apps/private-web/src/server/notifications/time-zone.ts).
- [Contrato](../../../packages/contracts/src/notifications.ts),
  [consulta](../../../apps/api/src/modules/notifications/infrastructure/notifications.database.ts),
  [demo](../../../apps/private-web/src/server/demo/api.ts) y
  [acción compartida](../../../packages/ui/src/components/domain/critical-alert.tsx).
- [Recorrido multiancho](../../../tests/e2e/accessibility/uxd-reliable-notifications.spec.ts),
  [accesibilidad y roles](../../../tests/e2e/accessibility/uxd-notifications.spec.ts) e
  [integración](../../../tests/integration/notifications.test.ts).

## Verificación inicial (`1a1167e`)

3 de diciembre de 2026. Demo Dueño, Hielo Polar del Norte / Laura Méndez. Reloj congelado
`2026-10-20T16:00:00Z`. Navegador y capturas en `mcr.microsoft.com/playwright:v1.62.1-noble`.
Cobertura dirigida: 375, 390, 768, 1280, 1440 y 1920 px, más tamaños/roles/estados compartidos.

| Comprobación                      | Resultado                                                                                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Dependencias de private-web       | 5/5 tareas de compilación                                                                                                                  |
| `pnpm check`                      | Formato, lint, tipos, límites de módulos, infraestructura, identidad, colores, contraste y catálogo; 204 archivos y 1546 pruebas aprobadas |
| `pnpm build`                      | 14/14 tareas                                                                                                                               |
| Integración dirigida con Chromium | 2 archivos, 20/20 pruebas                                                                                                                  |
| UI dirigida en contenedor oficial | 51/51 pruebas, más 5/5 del marco común                                                                                                     |
| Integración completa              | 24 archivos, 247/247 pruebas con Chromium                                                                                                  |
| UI completa                       | 4658 casos ejecutados; incidencias del primer pase detalladas y revalidadas abajo                                                          |
| UI final sin actualizar baselines | 329/329 aprobados, sin fallos ni reintentos; incluye los 43 casos fallidos del pase global                                                 |

Los logs completos y reportes permanecen en `tmp/uxd18/`, ignorado por Git. `full-report/`
conserva el primer pase global y `delivery-report/` la comprobación final sin actualización de
baselines. Estos resultados corresponden a la entrega inicial, antes de abrir el PR; la
revalidación de la corrección posterior se detalla abajo.

El primer pase visual detectó tres fallos del capturador al evaluar fuentes durante una navegación
que esperaba al servidor. Se añadió una espera explícita al detalle visible, sin cambiar tolerancias
ni reducir aserciones. La repetición completa de los casos dirigidos y las capturas correspondientes
pasó 51/51. El marco común pasó 5/5.

La ejecución global cubrió 4658 casos: 4613 aprobados directamente, 43 fallidos y dos
intermitentes que pasaron en el reintento previsto. Los 43 se acotaron a una espera de navegación
del anuncio «Enterado», diez capturas afectadas por el espaciado compartido de Resumen y 32
baselines del shell cuya ruta de fondo es `/notifications`. Se corrigió la espera y se restringió
el espaciado compacto a Avisos; el shell conserva su diseño y refleja el nuevo contenido de Avisos.
Las dos intermitencias fueron sincronización de trabajo offline y fotos pendientes; no se
modificaron esos flujos de Mantenimiento.

Los once casos de navegación y espaciado pasaron después de corregirlos, sin regenerar sus
referencias. Se actualizaron las capturas del shell de Avisos en el contenedor oficial y se
restauraron las de Resumen a su presentación anterior (175/175 comprobaciones). El diff final
contiene 85 baselines de Avisos, su detalle, la alerta compartida y el shell con Avisos de fondo;
ninguna baseline de Resumen cambia. La comprobación final pasó 329/329, sin fallos ni reintentos,
incluyendo todos los casos fallidos del pase global. No quedan fallos sin revalidar.

El primer pase de integración encontró dos recorridos ligados a las tarjetas anteriores. Se
adaptaron a la fila fijada y al panel, usando la identidad del aviso para distinguir un histórico
con el mismo título. Se conservaron las aserciones de auditoría, conflictos y transiciones. La
repetición dirigida pasó 20/20 y la global 247/247.

Se añadieron seis regresiones finales para respuestas concurrentes y revocación de acceso:
un POST con versión 2 seguido por GET con versión 3 conserva la versión 3 para la siguiente
acción; respuestas 401/403 eliminan contenido y mensajes privados, incluidos los confirmados.

En los seis anchos, la página no tiene desplazamiento horizontal. Las acciones y filtros medidos
tienen al menos 44 px de alto y 87 px de ancho; se verificaron teclado, foco, contraste real mediante
axe y los pares de tokens del repositorio, y zoom del 200 %. El panel no es fijo ni sticky.

## Corrección previa al PR

La revisión del demo detectó que «Ver detalle» recibía el 503 genérico de escritura. Ahora
`POST notifications/:id/read` responde con la lectura ficticia confirmada (`status: read`,
`readAt`, versión +1), sin marcar enterado ni resolver. Cubre el demo normal usado por las
capturas y `alert-announcement`; mantiene autorización, clave de idempotencia, `if-match`,
404 y rechazo en modo lectura. Leer un aviso ya leído no retrocede su estado.

El escenario de anuncio también acepta «Enterado» sobre la versión original o la proyección
de lectura recién confirmada, y rechaza las demás versiones. Esto permite probar la secuencia
lectura → Enterado sin almacenar estado en el demo. La API de producción no cambia.
Enterado directo registra también `readAt`; un aviso resuelto no puede volver a enterado.

Centro y detalle conservan una versión confirmada si un GET autorizado devuelve una anterior;
una versión posterior sí prevalece. Sólo se concilian IDs presentes en consultas autorizadas,
se reaplican filtros y se ocultan conteos inciertos. Un 401/403 limpia las confirmaciones y un
404 retira el aviso. La retención vive en la pantalla y contexto actuales, sin almacenamiento:
una navegación o recarga del demo vuelve a sus datos ficticios originales.

Por debajo de 1280 px se conserva únicamente «Volver a avisos»; su filtro, cursor y restauración
de foco permanecen. El breadcrumb sigue disponible en escritorio, sin cambiar `DetailLayout`.

Se regeneraron únicamente 14 baselines afectadas de panel/detalle y las cinco capturas
explicativas `detail-*`. Se mantienen 14 capturas explicativas en total. Los demás PNG,
incluidos los de Resumen, permanecen iguales a la entrega inicial.

Revalidación del 3 de diciembre de 2026, con evidencia en `tmp/uxd18-review/`:

| Comprobación                                          | Resultado                                                                                         |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Dependencias de private-web                           | 5/5 tareas                                                                                        |
| `pnpm check`                                          | Todos los gates aprobados; 204 archivos y 1559 pruebas                                            |
| `pnpm build`                                          | 14/14 tareas                                                                                      |
| API del demo                                          | 91/91 pruebas, incluidas lectura, claves, versiones, no persistencia y transiciones               |
| Integración con API real y Chromium                   | 20/20 pruebas de notificaciones y servicios compartidos                                           |
| Recorrido UXD-18                                      | 45/45; incluye clic real a 1280 px, fila/panel Leída, ausencia de error, filtro y foco de regreso |
| Baselines de detalle afectadas                        | 28/28 comprobaciones; sólo 14 PNG cambiaron                                                       |
| Regresión visual y accesible sin actualizar baselines | 330/330, sin fallos ni reintentos                                                                 |

El reporte final es `tmp/uxd18-review/delivery-report/`. La suite global de 4658 casos de la
entrega inicial se conserva como antecedente; en esta corrección se repitió la cobertura afectada.
Las capturas de escritorio verifican la ausencia del error de lectura y la marca «Leída».

## Capturas explicativas

14 imágenes, separadas de las baselines obligatorias:

- Lista: [375](images/list-375.png), [390](images/list-390.png), [768](images/list-768.png),
  [1280](images/list-1280.png), [1440](images/list-1440.png), [1920](images/list-1920.png).
- Detalle/selección: [390](images/detail-390.png), [768](images/detail-768.png),
  [1280](images/detail-1280.png), [1440](images/detail-1440.png), [1920](images/detail-1920.png).
- [Críticas fijadas](images/pinned-1280.png), [vacío filtrado](images/empty-390.png),
  [error recuperable](images/error-1280.png).

## Límites y entrega

El demo conserva su política de escrituras simuladas sin persistencia. Las transiciones persistentes,
auditoría e idempotencia se validan contra la API real con PostgreSQL y Chromium.

Las baselines modificadas requieren la aprobación UX de `docs/qa/phase-6/ui-quality.md` antes de
integrar. Tras esta corrección se abre el PR hacia `main`, sin hacer merge. Se conservan fuera del commit los cambios locales
previos de `next-env.d.ts` y `public/sw.js`; las capturas históricas generadas incidentalmente por la
integración no forman parte de UXD-18.
