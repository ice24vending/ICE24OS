# UXD-23 · Correspondencia de estados del tablero

Inventario anterior a la implementación, sobre `main` `15a8de2034584ea99c2841aa93814c6d4d4c360e`.

## Fuentes y alcance

- [Máquina de estados del dominio](../../../packages/domain/src/work-order-state.ts): nueve estados y transiciones con precondiciones explícitas.
- [Contrato de lectura de órdenes](../../../packages/contracts/src/private/maintenance/work-orders.ts): la colección expone estado, prioridad, fecha límite y aviso efectivo; no expone el resultado de la revisión vigente ni el historial de reaperturas.
- [Contrato de ejecución y revisión](../../../packages/contracts/src/private/maintenance/evidence.ts): resultados `conforming`, `observations` y `nonconforming`; revisiones `draft`, `closure` y `correction`.
- [Persistencia y autorización](../../../apps/api/src/modules/work-orders/infrastructure/work-orders.store.ts): `closeExecution`, `review`, `assign` y `applyTransition`.

La agrupación es una proyección visual. No habilita arrastre ni modifica permisos, reservas offline, concurrencia, evidencia, auditoría o transiciones. Los conteos corresponden exclusivamente a las órdenes mostradas bajo los filtros actuales; no son totales globales.

## Estado → columna

| Estado persistido   | Columna                            | Significado visible                                           | Tono de columna                  |
| ------------------- | ---------------------------------- | ------------------------------------------------------------- | -------------------------------- |
| `scheduled`         | Pendientes de iniciar              | Programado; aún no inicia la ejecución                        | Neutro                           |
| `upcoming`          | Pendientes de iniciar              | Próximo; ventana de aviso alcanzada, sin iniciar              | Neutro                           |
| `overdue`           | Pendientes de iniciar              | Vencido; fecha límite superada, sin iniciar                   | Neutro                           |
| `in_progress`       | En atención                        | Ejecución iniciada o reabierta                                | Azul                             |
| `with_observations` | Con seguimiento                    | Cierre con observaciones y seguimiento obligatorio            | Azul; observación en tarjeta     |
| `nonconforming`     | Con seguimiento                    | Resultado no conforme y seguimiento obligatorio               | Azul; incidencia roja en tarjeta |
| `completed`         | Cierre conforme                    | El dominio exige resultado conforme y evidencia de cierre     | Verde                            |
| `corrected`         | Correcciones registradas           | Corrección versionada; consultar el resultado en la ejecución | Azul                             |
| `cancelled`         | Anuladas, fuera del tablero activo | Anulación autorizada, historia conservada                     | Neutro                           |

`corrected` no implica resultado conforme. La corrección permite los tres resultados de ejecución y la colección no entrega ese dato. Por ello se mantiene separado de los cierres conformes, sin presentarlo como satisfactorio, resuelto o pendiente de revisión. No se consulta el detalle individual de cada orden para fabricar agregados.

El detalle ofrece «Consultar ejecución», donde se consultan el resultado y las revisiones. Dentro de cada grupo, el orden inicial coloca primero las críticas y después ordena por fecha límite; el folio resuelve empates. Una columna elegida por el usuario sustituye ese orden inicial dentro del grupo. La tabla sólo anuncia `aria-sort` para esa elección explícita.

El Tablero presenta todas las órdenes de la página cargada (hasta 100), con Anuladas plegadas aparte y sin «Cargar más». La Lista conserva su límite inicial de 20 y los incrementos existentes. «Siguiente página» conserva cursor, filtros y presentación, y se ofrece cuando se ha desplegado la página cargada. Los conteos excluyen las anuladas mientras permanezcan plegadas. Ninguna vista presenta estos datos como total global ni como ordenamiento de registros todavía no consultados.

`in_progress` incluye una reapertura autorizada. No existe un estado independiente `reopened`: el historial del detalle conserva su motivo y evento. La tarjeta no inventa una etiqueta de reapertura sin ese historial.

Las etiquetas Programado, Próximo, Vencido, prioridad y fecha límite se conservan en cada tarjeta. La prioridad no cambia la etapa. No se inventa una ventana de siete días: `upcoming` ya deriva del aviso efectivo del dominio.

## Transiciones autorizadas existentes

| Origen                                                         | Acción     | Destino             | Condiciones principales conservadas                            |
| -------------------------------------------------------------- | ---------- | ------------------- | -------------------------------------------------------------- |
| `scheduled`                                                    | `notify`   | `upcoming`          | Aviso configurado alcanzado y fecha límite aún no superada     |
| `scheduled`, `upcoming`                                        | `expire`   | `overdue`           | Fecha límite alcanzada                                         |
| `scheduled`, `upcoming`, `overdue`                             | `start`    | `in_progress`       | Técnico responsable con acceso vigente                         |
| `in_progress`                                                  | `complete` | `completed`         | Ejecución/evidencia completas y resultado conforme             |
| `in_progress`                                                  | `observe`  | `with_observations` | Resultado con observaciones, seguimiento y motivo              |
| `in_progress`                                                  | `reject`   | `nonconforming`     | Resultado no conforme, seguimiento y motivo                    |
| `completed`, `with_observations`, `nonconforming`              | `correct`  | `corrected`         | Corrección versionada y validada, permiso de revisión y motivo |
| `completed`                                                    | `cancel`   | `cancelled`         | Revisión de anulación autorizada y motivo                      |
| `completed`, `with_observations`, `nonconforming`, `corrected` | `reopen`   | `in_progress`       | Revisión de reapertura autorizada y motivo                     |

Todas las transiciones conservan comprobación de permiso y versión esperada. Las operaciones `review` y `request_correction` registran revisión o solicitud y no alteran por sí solas el estado. Reasignar sólo se permite antes de iniciar. La reserva offline y el ámbito de cuenta/sucursal/máquina siguen en los comandos y consultas existentes.

## Consumidores inspeccionados

- `work-orders-screen.tsx`: colección y etiquetas del detalle; recibe únicamente órdenes autorizadas y paginadas.
- `work-orders-screen.stories.tsx`: catálogo visual de lista, tablero y detalle.
- `work-orders-collection.test.tsx`: correspondencia exhaustiva, separación de resultados, orden y navegación real.
- `users/member-screen.tsx`: sólo reutiliza las etiquetas de estado; se conservan.
- `tests/e2e/maintenance/reliable-work-orders.spec.ts`: recorrido, foco y desplazamiento del tablero, actualizado dentro de UXD-23.

No se modifica ningún componente compartido de `packages/ui` ni sus variantes.
