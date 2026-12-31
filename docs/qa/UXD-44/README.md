# UXD-44 · Mantenimiento

## Recorrido

1. En la demo, elegir Dueño y Operación con actividad. A 1440 × 900 comparar Resumen y Calendario. Mover el día con las flechas, pulsar Hoy y comprobar la agenda lateral. En celular aparece debajo.
2. En Actividades elegir Vencidas. Abrir Más filtros, elegir el rango y quitarlo con su ficha. Abrir la orden y volver. Confirmar el foco, la consulta y la opción Asignar técnico cuando corresponda.
3. En Tickets alternar Tabla y Tarjetas. Abrir un folio y volver. En Órdenes alternar Lista y Tablero, abrir la hora de una fecha vencida y consultar el seguimiento. Repetir con Técnico y Solo lectura.

## Criterios y evidencia

- Encabezado, indicadores y filas compartidos con Resumen en @ice24/ui. Historias de Lista y pruebas de layouts. Las pruebas de Actividades y Tickets cubren cero, valores positivos, totales incompletos y destinos.
- Las pestañas se conservan en móvil, tableta, menú contraído o incompleto y al cambiar entre vistas con filtros activos. En escritorio se contrastan los cuatro destinos con los enlaces del menú del rol.
- Calendario y Actividades conservan el orden y las fechas locales. La prueba de Mantenimiento verifica 42 días y el retorno a la agenda. La fecha límite de la orden muestra aviso con icono, con hora y zona desplegables.
- Tickets muestra sucursal y sistema. Órdenes ofrece máquina y actividad. El contrato de órdenes sólo entrega el identificador de sucursal y no incluye el sistema. Queda pendiente disponer de esos nombres, sin consultas nuevas.
- Pendiente de #132, acceso directo a Vencimientos de filtros por componente y periodo. No hay una fuente específica en la colección actual.
- Pendientes la revisión de Dirección, la auditoría de QA y las referencias visuales. No se regeneraron capturas de referencia.

## Pruebas

- Instalación congelada correcta. `pnpm check` pasó con 1934 pruebas en 234 archivos, 101 pares de contraste y 66 componentes. La compilación con `ICE24_STORAGE_ORIGIN=http://127.0.0.1:54329` completó 14/14 tareas. Integración completa con `ICE24_BROWSER_TESTS=1`, Chrome instalado y configuración temporal, 283/283 en 24 archivos. Se restauraron por ruta las 20 capturas históricas.
- Playwright 1.62.1 Noble, proyectos de accesibilidad y Mantenimiento, incluido teclado. De 2990 casos pasaron 2823 al primer intento y 13 al reintentar. Fallaron 154. Se repitieron los casos funcionales afectados, sin repetir las 2990 pruebas.
- Las 132 diferencias visuales se distribuyen entre UXD-23 (8), UXD-20 (6) y UXD-14 (118, cinco del marco de Mantenimiento). Se mantienen las tolerancias y las referencias.
- Los otros tres fallos de UXD-14 y tres de confirmación de alerta se reproducen en el piloto `2a9c24ab`. En diagnósticos temporales pasaron los seis al desplegar el aviso y confirmar con Enter, abrir «Más detalle» antes de buscar la tabla y volver al inicio para medir el indicador completo con axe a 1600 y 1920 px. Revisar el clic de confirmación a 1280 px, donde el botón siguió visible en la primera comprobación.
- Los 16 fallos funcionales de Mantenimiento pasaron tras corregir nombres accesibles, ancho de indicadores, aviso de fecha, medición de pestañas y alineación. Primera repetición 109/111, segunda 16/17, ambas con diagnósticos temporales. UXD-41 pasó 9/9, incluida la geometría de #154 a 320, 360 y 390 px.
- Última repetición 28/28 en `uxd-44.spec.ts` y las dos comparaciones de navegación de `uxd-frame.spec.ts`. Las seis vistas se revisan con axe, flechas, apertura y regreso con foco en Dueño, Administrador de sucursal, Técnico y Solo lectura. Zoom CSS al 200 % en 768, 1280, 1440 y 1920 px. En 320 y 375 px se usó densidad 2×, pendiente el zoom táctil real.
- A 1440 × 900, el calendario completo, la lista de actividades, las barras de resultados de tickets y órdenes y el inicio de los detalles cumplen el umbral de 450 px para el comienzo del contenido. Hay 28 capturas locales en `tmp/uxd44-*.png` a 1440 y 375 px de Dueño y Técnico, vacío y error. Confirmar con Calixto el dato secundario de Órdenes y la conservación de pestañas con filtros activos.

## Ajustes del 30 de diciembre de 2026 · #180, #165 y #132

- **Calendario.** Demo con datos, Dueño, reloj del 20/10/2026. Elegir 1, 12, 20 y 19 de octubre (0, 1, 2 y 7 actividades). A 1440 × 900 y 1920 × 970 las alturas de agenda de 80, 310, 554 y 1894 px pasaron a 306 px como el mes (y=494–800). Probar Av Pág, Tab y cambio de día. La lista vuelve arriba. Semana, Día y la agenda apilada fluyen con la página.
- **Detalles y tablas.** Revisar TKT-000001 y TKT-000002, ambos accesos a la asignación y regreso con foco. En OT-000001 comparar Consultar ejecución como Dueño e Iniciar orden como Técnico. Unitarias de orden, permisos, datos ausentes y bloqueos. Desde 1280 px, «Ver ticket» ocupa una línea (44 → 22 px). Etiquetas de órdenes de 44/32 → 44/44 px.
- **Espaciado.** En ambos escritorios, de 0 a 16 px entre barra y ruta en ticket, orden, Reportar una falla, Perfil, Máquinas, Sucursales, Avisos, Auditoría, Trabajos y Administración ICE24. Ruta, regreso y título de ambos detalles alineados en x=280 y 292 respectivamente. Listas sin duplicar los 16 px. Operación gana 8 px.
- **Marino.** Revisar menú y encabezados a 320, 375, 768 y 1440 px. Texto, descripción y foco en el extremo claro del degradado alcanzan 10.11:1, 7.83:1 y 3.74:1. Chrome pasó las cuatro pruebas de medición y captura y la del menú. Hay 20 capturas de Dueño y Técnico y 16 del menú y encabezados en `tmp/uxd44b-*.png`.
- **Teclado y axe.** Cuatro roles a 320, 375, 768, 1280, 1440 y 1920 px. Zoom 200 % emulado por escala de página en los dos menores y CSS en los demás. En el grupo 9, Av Pág continuaba desplazando la lista tras Tab y el enlace terminaba 64, 100 y 148 px por encima del borde. Con desplazamiento inmediato quedó 57 px dentro. Pasaron 249/249.
- **Cierre.** `pnpm check` pasó 1940 pruebas en 234 archivos, 102 pares y 66 componentes con formato temporal del encargo local. Compilación 14/14. Integración con Chrome 283/283 en 24 archivos. Se restauraron 20 evidencias.
- **UI oficial.** En 12 grupos pasaron 2858 de 2996. Fallaron las mismas 132 referencias y seis recorridos. Tras abrir la fila antes de «Marcar enterado» y exigir el anuncio de auditoría, pasaron 3/3 y los grupos 3, 5 y 7 completos (750/750). La demo confirma sin guardar. El rediseño `53bd1fbc` agrupó también la tabla en «Más detalle». Al abrirlo pasó la selección de 1, 3 y 7 registros.
- **Grupo 12.** En Resumen con un registro a 1600 y 1920 px, Enter desplazaba 234 px y la barra dejaba 22,8 de 84 px del indicador a la vista. Al volver arriba se comprueban posición, tamaño y axe. La repetición de los 16 casos afectados dejó un aprobado y 15 diferencias exclusivamente visuales. Dos se alcanzaron por primera vez (1681 → 2014 px de alto con el encabezado, accesos rápidos y detalle desplegado). Resultado combinado con repeticiones, 2862 aprobadas y 134 diferencias (120 UXD-14, 6 UXD-20, 8 UXD-23). Pendiente validar referencias con Dirección. Sin cambios de tolerancia ni de imágenes base.
