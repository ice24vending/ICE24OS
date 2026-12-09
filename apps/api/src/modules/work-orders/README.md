# Órdenes de trabajo — F7-03/04

API privada `/v1/work-orders`. Lista por cursor, detalle, opciones desde ticket/actividad, creación, asignación y transiciones. El controlador valida contexto y delega a la unidad transaccional; la tabla de estados y sus guardas residen en `@ice24/domain`.

Los contratos de equipo publicados por la migración permiten leer máquina/versión, conservar definición y modificar únicamente responsable/estado de una actividad. No se borran ni reescriben definiciones históricas. Las transiciones usan hechos de servidor: los requisitos de ejecución y revisión permanecen insatisfechos hasta P4/P5.

`If-Match` es la versión del origen al crear y de la orden al modificar. `Idempotency-Key` se vincula a actor, cuenta, operación y hash de datos/versión. Toda escritura y su auditoría confirman o revierten juntas. Un replay vuelve a comprobar contexto, permiso, ámbito y máquina vigente. Un cambio de sucursal bloquea mutaciones de la orden hasta revisión.

Permisos: `maintenance.orders-read/assign/execute/review`. OW/OP asignan; TC inicia solo su orden; AU/IO/IA leen en su ámbito. F7-D04 es provisional. Lectura y módulos deshabilitados se respetan en API/BFF. No se ofrecen descargas offline aún.

Diagnóstico operativo: correlación HTTP estándar y `audit.events` con `WorkOrderCreated`, `WorkOrderAssigned`, `WorkOrderTransitioned`, `TicketAssigned` y `TicketWorkOrderStarted`. Errores normalizados 400/403/404/409, sin datos de otros ámbitos. Ver `docs/runbooks/maintenance.md` y pruebas de integración `tests/integration/work-orders.test.ts`.

## UXD-25: opciones de ejecución por definición

`activityInputSchema` y `accountMaintenanceActivitySchema` aceptan `executionGuide` opcional con `version: 1`, listas `diagnosis`, `activitiesPerformed`, `tests`, `recommendation` y `allowNoRecommendation` opcional. Cada opción tiene código estable, etiqueta, `requiresExplanation` y `anomaly` opcionales. La escritura de plantillas y componentes valida estos contratos; las versiones publicadas y las órdenes conservan su definición congelada. Las lecturas y OpenAPI derivados de los mismos esquemas incluyen la guía. No se modifica una definición publicada ni se completa una antigua desde el catálogo actual.

La ejecución admite `guided` opcional de versión 1 con selecciones por apartado. `__other__` exige la explicación en el texto del apartado (al menos cinco caracteres); `__none__` sólo es válido y exclusivo en recomendación si lo permite la definición. Una opción con `requiresExplanation` también exige ese texto; una anomalía requiere explicación, resultado con observaciones o no conforme y seguimiento. `validateGuidedExecution` comprueba pertenencia incluso al guardar borrador; `assessWorkOrderExecution` añade requisitos de cierre. Se conservan checklist, campos, lecturas/unidades/rangos, fotos verificadas, lotes y firmas. Las piezas previstas nunca se copian a consumos.

Una sección ausente en `guided` conserva su contrato de texto histórico; una lista vacía significa sección guiada todavía sin responder. Esto permite leer borradores, paquetes de formato 1 y operaciones previas, y combinar explícitamente un campo histórico con otro guiado durante la resolución de conflictos. Texto y selecciones del mismo apartado se resuelven juntos. No se infieren códigos a partir de narrativas.

`maintenance.work_order_executions.execution` conserva el payload en JSONB de cada revisión append-only; no requiere migración ni backfill. Guardado, cierre, corrección y sincronización pasan por `appendExecution`, manteniendo autorización por objeto, versión esperada, idempotencia, referencias de evidencia y auditoría en la misma transacción. El historial incluye las selecciones originales sin consultar versiones posteriores. Compatibilidad de despliegue: servidor y consumidores actualizados aceptan datos anteriores; clientes anteriores con esquemas estrictos deben actualizarse antes de descargar definiciones con guía.
