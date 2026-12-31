# UXD-45 · Navegación y tarjetas

## Cómo probarlo en la demo

Con Dueño, datos normales y el reloj del 20 de octubre de 2026, comparar 1440 × 900 y 375 × 900. Las 20 capturas locales están en `tmp/uxd45-owner-{1440,375}-*.png`. Las móviles usan la altura del contenido para evitar que la barra inferior cubra la captura.

- **Menú.** Abrir Máquinas, Solicitudes, Bitácora sanitaria, Configuración y Centro de sincronización. Desde 75rem, la barra local desaparece al expandir un menú completo. Contraerlo y comprobar que vuelve. La prueba de cuenta sin enlace conserva la barra. Administración ICE24 conserva sus secciones.
- **Cuenta.** Entrar en Componentes y frecuencias, recargar y volver. Se conserva la selección de `/account?pestana=configuracion`. El enlace aparece para Dueño y Solo lectura. Administrador de sucursal y Técnico no lo reciben en la demo.
- **Ficha.** Abrir una máquina con clic y con Enter. El título recibe foco sin marco. Probar flechas, Inicio, Fin y Volver a Máquinas. El foco regresa a la fila. La pestaña azul queda visible y la barra se desplaza internamente.
- **Agenda.** En octubre elegir los días 1, 12, 20 y 19 (0, 1, 2 y 7 actividades). En escritorio aparecen 0, 0, 1 y 6 pendientes de ver completas. Av Pág desplaza la lista y al final desaparece el texto. La altura coincide con el mes. En la agenda apilada no aparece.
- **Avisos.** Elegir Tarjetas y alternar orden y filtro. Verificar una, dos y tres columnas según el espacio, etiquetas completas y acciones alineadas. Abrir el detalle y volver. A 375 px se abre una página y a 1440 px un panel.

## Verificación

- Unitarias dirigidas, 85/85. Las pruebas de navegación buscan el enlace del menú en escritorio y los botones donde se conserva la barra. Se mantienen las comprobaciones de contenido, selección y teclado.
- Chrome y axe, 24 combinaciones de cuatro roles a 320, 375, 768, 1280, 1440 y 1920 px. Pasaron 14 al primer intento y 10 al repetir tras igualar las etiquetas, esperar el contenido visible y finalizar una recarga de desarrollo. Sin infracciones graves o críticas. Zoom 200 % emulado con escala de página en los dos anchos menores y CSS en el resto. Pendiente dispositivo físico.
- Chrome, 23/24 recorridos del repositorio. El cambio a Transferencias pasó 3/3 al esperar a que Máquinas estuviera lista. Capturas móviles y navegación de historial, 1/1.
- La prueba de red lenta detectó una segunda espera al consultar el menú. Se usó la consulta rápida del marco solo en la demo. Pasaron las 10 pruebas de plantillas y después `pnpm check` con 1948 pruebas en 235 archivos, 102 pares de contraste y 66 componentes. Se dio formato temporal al encargo local de UXD-44 y se restauró por hash.
- Compilación con `ICE24_STORAGE_ORIGIN=http://127.0.0.1:54329`, 14/14. Integración con Chrome instalado e `ICE24_BROWSER_TESTS=1`, 283/283 en 24 archivos. Se restauraron las 20 evidencias históricas.
- Playwright 1.62.1 Noble, 12 grupos. Primera vuelta, 2850/2996. Las 134 diferencias visuales coinciden por nombre con UXD-44 (120 de UXD-14, 6 de UXD-20 y 8 de UXD-23). Cambian el menú, la barra de secciones, la ficha y la cuadrícula de Avisos dentro de referencias ya pendientes. Sin actualizar imágenes ni tolerancias.
- Los 12 fallos funcionales pasaron en una repetición de 19/19. Se conserva la navegación en Reportar una falla y en Tickets filtrados. En móvil se mide cada enlace completo al desplazar la barra y se vuelve al activo. Los estados de carga usan el enlace visible y la prueba de Resumen espera el documento nuevo antes de abrir Más detalle.
- El informe local de cierre `tmp/uxd45-report.md` registra los resultados sobre el commit final. Pendiente la aprobación visual de Calixto.
