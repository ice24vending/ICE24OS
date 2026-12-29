# UXD-43A · Menú y Resumen (#180)

Piloto del 29/12/2026. El menú claro expone todos los enlaces permitidos y comparte el contador de la campana. El Resumen destaca un único indicador urgente y ordena avisos y máquinas antes de los accesos, estados y tareas. «Más detalle» conserva la vista rápida, las tres gráficas y sus tablas. Se reutilizan los datos cargados, sin consultas adicionales.

| Criterio de #180                    | Evidencia o pendiente                                                                                                                                                             |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dirección aprueba el piloto         | Pendiente en la demo. Confirmar con Calixto la jerarquía, Manrope y el logo con OS (DEC-020) antes de extender el diseño.                                                         |
| Permisos, funciones y accesibilidad | Pruebas de secciones, enlaces, conteos, acciones, lectura, estados vacíos y errores. Verificación con axe, Tab, Enter, Escape, regreso con foco y zoom al 200 %.                  |
| Celular, tableta y escritorio       | Playwright a 320, 375, 768, 1280, 1440 y 1920 px para Dueño, Administrador de sucursal, Técnico, Solo lectura y Administrador ICE24. Incluye poca altura, cajón y menú contraído. |
| Auditor QA                          | Pendiente de revisión en el futuro PR.                                                                                                                                            |

## Recorrido de la demo

1. Elegir Dueño y «Operación con actividad». Abrir Resumen a 1440 × 900. Sin desplazar la página se ven el saludo, los indicadores y las tres filas de «Lo que sigue».
2. Abrir «Atender» en un aviso y luego en una máquina. Volver a la fila. Revisar «Ver pendientes», los filtros de «Tus máquinas» y el regreso a la vista rápida dentro de «Más detalle».
3. Cambiar a Técnico y a modo lectura. Comparar los accesos. «Nueva lectura sanitaria» conduce a Bitácora, donde «Nueva lectura» abre la simulación existente.
4. Probar el escenario sin actividad ni máquinas, contraer el menú y recargar. En celular, revisar el quinto indicador a todo el ancho y cerrar el cajón con Escape.

## Resultados

- Instalación congelada correcta. El lockfile solo sustituye Montserrat por Manrope variable 5.3.0.
- `pnpm check` pasó con 1920 pruebas en 234 archivos y 101 pares de contraste. Se usó `VITEST_MAX_WORKERS=2`.
- `pnpm build` con `ICE24_STORAGE_ORIGIN=http://127.0.0.1:54329` pasó las 14 tareas, incluido el portal público.
- Integración completa con `ICE24_BROWSER_TESTS=1` y Chrome instalado mediante configuración temporal. Pasaron 283/283 pruebas en 24 archivos después de actualizar el selector de Administración. Se restauró la evidencia histórica por ruta.
- Contenedor oficial Playwright 1.62.1 Noble. Pasaron 91/91 pruebas del piloto y regresión. Tras ajustar la sucursal del aviso, el lote ampliado con preflight de lector de pantalla y capturas pasó 117/118. SR-11 agotó los 120 s bajo carga y pasó solo en 55 s con el mismo plazo.
- Revisión local de 21 capturas en `tmp/uxd43a-*.png`. Resumen de Dueño y Técnico a 1440, 768 y 375 px, menú contraído, cajón y vacío. Calendario, ficha de máquina, Tickets, Órdenes, Ejecutar orden y Bitácora a 1440 y 375 px sin desbordamiento horizontal. Se trasladó DEMO a la franja superior. El reloj de las capturas está fijado por la suite.
- La comparación visual fallará hasta actualizar las referencias en UXD-43B tras la aprobación. No se regeneraron capturas de referencia ni se modificaron tolerancias o CI.
