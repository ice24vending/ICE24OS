# Registro normalizado de decisiones abiertas

Este registro agrupa sin perder trazabilidad las 94 preguntas del PRD, 20 pendientes del TRD, 34 preguntas de UI/UX y 20 de AppFlow. Las referencias por rango significan que cada pregunta del rango hereda estado, responsable y fecha objetivo hasta que se descomponga durante su fase.

Prioridad: `P0` bloquea Fase 1/producción inmediata; `P1` bloquea MVP-1; `P2` bloquea una fase posterior; `P3` optimización. Estados: Decidida, Propuesta, Pendiente externo o Diferida.

| ID | Decisión normalizada | Prioridad | Estado | Responsable A | Fecha objetivo | Trazabilidad |
|---|---|---:|---|---|---|---|
| DEC-001 | MVP, módulos y métricas | P0 | Propuesta | Dirección/Product Owner | 21/08/2026 | PRD 1–5; UI 5–6,17; Flow 1 |
| DEC-002 | Cloud, región, dominios y entornos | P0 | Propuesta | Dirección/Tech Lead | 21/08/2026 | TRD 1,11; PRD 86,94 |
| DEC-003 | Stack y runner unitario | P0 | Decidida: Vitest/Node 24 | Tech Lead | 17/08/2026 | PRD 94; Project Rules 5 |
| DEC-004 | Matriz de autorización y sensibilidad | P0 | Propuesta | Seguridad/Product Owner | 28/08/2026 | PRD 6–12,41,46–48,71,80; UI 15–16,27–28; Flow 2,14–15,18 |
| DEC-005 | Identidad, 2FA, recuperación y sesiones | P0 | Propuesta | Seguridad/Operación | 28/08/2026 | PRD 8–11; TRD 6,18; UI 25–26 |
| DEC-006 | Código ICE24, seriales y transferencias | P0 | Propuesta; transferencias decididas (RA-01-D5/D6) | Operación/Product Owner | 28/08/2026 | PRD 13–20; TRD 12; Flow 3,13; Req. Adic. v1.1 (14/10/2026) |
| DEC-007 | SLO, capacidad, RPO/RTO y soporte | P0 | Propuesta | Service Owner/Tech Lead | 28/08/2026 | PRD 86,92–93; TRD 2–3,20 |
| DEC-008 | Retención, privacidad y cancelación | P0 | Pendiente externo | Jurídico/Privacidad | 11/09/2026 | PRD 39,46–49,60,84,92; TRD 10,17; UI 20 |
| DEC-009 | Plantillas de mantenimiento y reglas técnicas | P1 | Decidida parcial (RA-01-D7–D11) | Responsable Técnico | 04/09/2026 | PRD 21–26; UI 10–11,14; Req. Adic. v1.1 (14/10/2026) |
| DEC-010 | Catálogos sanitarios, límites y restricciones | P2 | Decidida parcial: catálogo sanitario universal, frecuencia editable (RA-01-D12) | Responsable Sanitario | Antes de Fase 8 | PRD 27–39; TRD 15–17; Flow 4,7,20; Req. Adic. v1.1 (14/10/2026) |
| DEC-011 | Inventario, refacciones y aprobaciones | P2 | Diferida | Operación/Almacén | Antes de Fase 9 | PRD 40–45 |
| DEC-012 | Documentos, reportes, PDF y autenticidad | P2 | Pendiente externo parcial | Product Owner/Jurídico | Antes de Fase 10 | PRD 46–55; UI 18–21,30,33; Flow 10–11,19 |
| DEC-013 | Portal público, QR y analítica | P2 | Pendiente externo | Product Owner/Privacidad | Antes de Fase 10 | PRD 56–61; TRD 17; UI 18–20,30,33 |
| DEC-014 | Formatos Excel, deduplicación y corrección | P2 | Pendiente externo | Comercial/Data Lead | Antes de Fase 11 | PRD 62–67; TRD 14 |
| DEC-015 | Tarjetas, costos y facturación | P2 | Diferida | Comercial/Finanzas | Antes de Fase 11 | PRD 68–72 |
| DEC-016 | Pedidos, reparto, pago y evidencia | P2 | Diferida | Comercial/Operación | Antes de Fase 12 | PRD 73–81; UI 27–28; Flow 4–5,12 |
| DEC-017 | Stripe, mora, reembolsos y cancelación | P2 | Diferida | Finanzas/Jurídico | Antes de Fase 5 productiva | PRD 82–85; Flow 8 |
| DEC-018 | Navegadores, accesibilidad, dispositivos y offline | P1 | Propuesta | UX/Tech Lead | 04/09/2026 | PRD 87–90; TRD 4–5,19; UI 7–9,12–13,24; Flow 6,9 |
| DEC-019 | Correo, mapas, malware y objetos | P0 | Propuesta | Tech Lead/Privacidad | 28/08/2026 | PRD 91; TRD 7–9 |
| DEC-020 | Marca, tipografía, logo y white label | P1 | Pendiente externo | Dirección/Marketing | 04/09/2026 | UI 1–4 |
| DEC-021 | Búsqueda, personalización y centro de tareas | P3 | Diferida post MVP-1 | Product Owner/UX | Tras piloto | UI 22–23,29,31–32; Flow 16–17 |
| DEC-022 | Reglas de transiciones y resolución humana | P1/P2 | Pendiente por dominio | Product Owner | Antes de cada dominio | Flow 3–14,20; PRD 17–20,25,29–31,65,67,78 |
| DEC-023 | Aprobación de prototipos | P1 | Decidida (30/10/2026, aprobada por Dirección: Axel Quevedo Zamudio y Eduardo Ramos; [ux-signoff](../qa/phase-6/ux-signoff.md)) | Product Owner | Antes de UI productiva | UI 34 |
| DEC-024 | Canal del correo de recuperación de acceso: hoy Supabase Auth genera y envía el enlace (ADR-017, F3); TASKS F5-12 espera recuperación soportada por el correo transaccional. Opciones: SMTP de Supabase Auth hacia el proveedor aprobado con plantilla versionada en el repositorio, o hook de envío de Supabase que entregue el token a ICE24 OS (exige ADR por manejo del token de un solo uso). Registrada por F5-12 como contradicción; no se decidió en código | P1 | Pendiente externo | Seguridad/Tech Lead | Antes de habilitar correo productivo | PRD RF-ID-005, RF-INT-002, CU-03; TRD 34; ADR-017; TASKS F5-12 |
| DEC-025 | Activación del proveedor de correo (ADR-019 en revisión): aceptación del ADR, esquema de firma de webhooks del proveedor, supresión tras rebote permanente, dominio remitente con DKIM/SPF/DMARC, DPA y transferencia de datos. F5-12 deja puerto, doble local y webhook con firma local; producción permanece sin envío | P1 | Pendiente externo | Tech Lead/Privacidad | Antes de habilitar correo productivo | PRD 91, RF-INT-002; TRD 17, 30; ADR-019; DEC-019 |
| DEC-026 | Hospedaje del worker persistente y de su scheduler. ADR-021 excluye workers persistentes de Vercel («la base usa pg_cron/PGMQ; cualquier cómputo persistente futuro exige ADR y presupuesto») y el TRD prevé un scheduler administrado que no dependa de un único proceso con cron local. Los consumidores de F5-06 a F5-12 y el scheduler de F5-13 se ejecutan en `apps/worker`: el tick lo hace cualquier réplica y la base coordina ventanas y arrendamientos, por lo que no hay un proceso único, pero el worker necesita un host. Opciones: contenedor persistente con presupuesto dentro del tope de ADR-015, o disparo administrado (pg_cron o Supabase Edge Functions) de lotes del worker. Registrada por F5-13; no se decidió en código | P1 | Pendiente externo | Tech Lead/Dirección | Antes de staging del worker | TRD Scheduler y Programación; ADR-015; ADR-021; TASKS F5-06–F5-13 |

## Criterio de cierre

## Propuestas de arranque F7 (02/11/2026)

P2 concreta provisionalmente F7-D04 / DEC-004 para tickets: OW/OP/TC pueden crear y registrar diagnóstico en su ámbito mientras el ticket está pendiente de asignación; AU/IO/IA consultan. Alternativa: reservar diagnóstico a OW/OP y permitir al técnico solo reportar. Responsable: Producto/Seguridad y Dirección. No otorga asignación, cierre ni acceso global a ICE24. Revisar en [F7-02](../tasks/task-f7-02.md) antes de aprobación productiva.

F7-D01 (evidencia/firma, DEC-009), F7-D02 (conflictos, DEC-022), F7-D03 (vigencia/bloqueo/cuotas, DEC-018), F7-D04 (permisos, DEC-004), F7-D05 (aviso/criticidad, DEC-009) y F7-D06 (calendario local, DEC-018) están detalladas con propuesta, alternativas y responsable en [phase-7-status](phase-7-status.md). **Aprobadas por Dirección el 15/12/2026** tal como estaban propuestas (F7-D01 a F7-D05), registradas en [phase-7-status](phase-7-status.md#respuestas-de-dirección--15122026) y en el #120; F7-D06 ya estaba aceptada por el Tech Lead. Preview: [ADR-026](../decisions/adr-026-protected-preview-demo.md), activación de negocio aprobada por Dirección el 15/12/2026 (#120).

La plantilla de F4 no relaciona actividades con componentes oficiales: no se inventa esa relación. Solo las actividades de componentes propios se retiran del futuro al desactivar su componente; los atrasos siempre se conservan. Responsable Técnico debe resolver el vínculo oficial antes de ampliar ese comportamiento.

Cada decisión debe registrar nombre del aprobador, fecha real, alternativa descartada, consecuencia, documentos impactados y enlace a ADR/catálogo. Si una propuesta cambia un requisito de mayor autoridad, se crea ADR y se actualiza la fuente antes de implementar.


## Precisiones provisionales P3 (03/11/2026)

- F7-D04 / DEC-004: OW/OP asignan; TC ejecuta solo lo asignado, con membresía y ámbito vigentes; AU/IO/IA consultan. La autorización delegada sigue authorize(). Revisiones finales requieren F7-07 y aprobación de Dirección/Seguridad.
- F7-D07 / DEC-009: la plantilla F4 no tenía procedimiento ni piezas previstas. Propuesta compatible: campos opcionales por actividad en nuevas versiones; las anteriores explicitan ausencia. No inferir piezas del catálogo de componentes. Las actividades programadas conservan su definición histórica al generar orden. Alternativa: exigir migración revisada de cada plantilla antes de permitir asignación. Responsable Técnico/Dirección. **Aprobada por Dirección el 15/12/2026** tal como estaba propuesta (#120).
- DEC-022 (reapertura F7): resuelta el 04/11/2026 mediante aprobación explícita del usuario solicitante en el chat: «Sí, aprobar esa regla». Cerrada/corregida → En atención, por Dueño/Administrador del ámbito, con motivo e historial conservado. AppFlow §15 actualizado; [ADR-028](../decisions/adr-028-work-order-reopening.md). No resuelve otras transiciones ni conflictos offline de DEC-022.
