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
- El informe local `tmp/uxd45-report.md` registra los resultados de `34ef1756`. Calixto aprobó esa demo y autorizó actualizar las referencias para esta entrega.

## Cierre del ajuste visual y del menú

- En `930f1129`, desde 48rem el fondo termina a 5 px de la última opción. En Chrome a 1530 y 800 px, Historial y los catálogos de cuenta y de ICE24 miden 54 px de alto por fila. A 375 px se conserva la distribución móvil. Pasaron los tres recorridos de teclado y foco. Capturas locales en `tmp/uxd45c-{1530,800,375}-{historial,componentes,ice24}.png`.
- En `e45ffb26`, la consulta del enlace empieza al resolver las capacidades, solo con alcance de cuenta y `equipment.read`. El plazo elegido es un segundo. Si la API falla o excede ese plazo, puede faltar el enlace en esa visita. Pasaron 23/23 pruebas dirigidas, incluidas las cuatro del menú.

### Referencias de 6ae27d1b

En Playwright 1.62.1 Noble se actualizaron solo las diferencias. Las 134 registradas coinciden por nombre con las 120 de UXD-14, 6 de UXD-20 y 8 de UXD-23. Para la galería se comprobaron 54 estados y anchos con y sin las reglas nuevas. Se aceptaron 39 adicionales, para un total de 173.

| Referencia                         | Estados                                                               | Anchos en px    | Imágenes | Cambio observado                                                                                |
| ---------------------------------- | --------------------------------------------------------------------- | --------------- | -------: | ----------------------------------------------------------------------------------------------- |
| `machine-record-history`           | movimientos, ubicación, propiedad, mantenimientos, tickets, auditoría | 1280, 1440      |       12 | El fondo pasó de 934 y 1094 px a 696 px.                                                        |
| `catalogo-componentes`             | alta, oficial, refacciones                                            | 768, 1280, 1440 |        9 | La barra del catálogo mide 212 × 54 px, también detrás del panel.                               |
| `configuracion-cuenta-componentes` | normal, lectura, vacío                                                | 768, 1280, 1440 |        9 | El catálogo pierde el margen vertical de las etiquetas y el fondo se ajusta a las dos opciones. |
| `configuracion-cuenta-modelo`      | normal, lectura, solo lectura                                         | 768, 1280, 1440 |        9 | El catálogo bajo el modelo conserva las dos opciones y pasa de 73 a 54 px de alto.              |

En esa entrega se restauraron 15 diferencias anteriores de navegación y pestañas. La actualización completa de la galería ya incluye los seis historiales a 768 px y las nueve vistas de carga, error y desconexión de Componentes a 768, 1280 y 1440 px.

Se revisaron Avisos, Máquinas y Reportar una falla a 360, 768 y 1920 px con datos ficticios, contenido cargado y sin avisos de Next. UXD-20 y UXD-23 solo guardan los dos extremos, por lo que se tomaron muestras locales a 768 px. La comprobación auxiliar pasó 58/58, incluidos los 54 casos de comparación, las dos muestras, el recorrido móvil y el Técnico con cinco opciones, foco, indicador y salto de línea.

### Verificación sobre 6ae27d1b

- `pnpm check` pasó con 1952/1952 pruebas en 236 archivos, 102 pares de contraste y 66 componentes. Se dio formato temporal al encargo local de UXD-44 y se restauró por hash.
- Compilación con `ICE24_STORAGE_ORIGIN=http://127.0.0.1:54329`, 14/14 tareas, 11 en caché. Integración con `ICE24_BROWSER_TESTS=1` y Chrome instalado, 283/283 en 24 archivos. Se restauraron las 20 evidencias históricas por ruta.
- Accesibilidad y mantenimiento en el contenedor oficial, sin actualizar referencias, 12/12 grupos con código 0. Los grupos 1 a 8 pasaron 250 cada uno y los grupos 9 a 12 completaron 249 cada uno. De 2996 pruebas, 2995 pasaron al primer intento y una de Tickets en el grupo 11 superó los 90 segundos y pasó al reintentar. Se repitió el grupo 11 completo con 249/249 al primer intento. Las 39 comparaciones adicionales de galería pasaron 39/39.
- Registros locales en `tmp/uxd45c-*.log`. El commit posterior solo documenta los resultados y no se repitieron las suites.

### Galería completa de referencia

Desde `f8f519e7`, el proyecto `visual` de Playwright 1.62.1 Noble enumeró 644 casos por ancho. En 12 partes sin actualización ni reintentos, 48 coincidieron y 2528 fallaron únicamente por diferencia de imagen estable durante la captura. No hubo fallos funcionales que repetir. Se conservaron las capturas reales de esas diferencias en `0942e629`, `45bd403e` y `4b578b77`. No se añadieron ni eliminaron referencias ni se cambiaron tolerancias.

| Grupo de capturas                            |  375 px |  768 px | 1280 px | 1440 px |    Total |
| -------------------------------------------- | ------: | ------: | ------: | ------: | -------: |
| Administración ICE24                         |      26 |      26 |      26 |      26 |      104 |
| Avisos                                       |      14 |      14 |      14 |      14 |       56 |
| Cuenta, usuarios, perfil y suscripción       |      77 |      71 |      71 |      71 |      290 |
| Equipos, ficha y catálogo                    |      60 |      57 |      51 |      51 |      219 |
| Mantenimiento, órdenes y campo               |     116 |     116 |     116 |     116 |      464 |
| Navegación, resumen y ejemplos               |      74 |      74 |      74 |      74 |      296 |
| Archivos, auditoría y trabajos               |      45 |      45 |      45 |      45 |      180 |
| Control sanitario                            |       9 |       9 |       9 |       9 |       36 |
| Sincronización, rutas y trabajo local        |      33 |      33 |      33 |      33 |      132 |
| Componentes, patrones, matrices y plantillas |     118 |     118 |     118 |     117 |      471 |
| Sucursales                                   |      28 |      28 |      28 |      28 |      112 |
| Tickets                                      |      42 |      42 |      42 |      42 |      168 |
| **Total**                                    | **642** | **633** | **627** | **626** | **2528** |

La segunda pasada en los tres grupos de CI sobre `4b578b77`, con dos procesos y sin actualizar, dio 2574/2576 (857/859, 859/859 y 858/858). A 375 px fallaron también en el reintento `ui-tkt-02--lectura--movil.png` y `sanitario-analisis--normal--movil.png`. Solo cambió la posición horizontal de la barra de secciones.

Las 418 hojas locales están en `tmp/uxd45g-hojas/index.html`. El archivo `revision.tsv` identifica las capturas que requieren atención. En los cuatro anchos, `resumen--carga` muestra el esqueleto y el encabezado accesible «Cargando el resumen…», pero el título visible tiene poco contraste sobre el fondo azul. La historia de escritorio `maqueta-expediente--normal--movil.png` ocupa 537 px a 375 px. En las páginas móviles largas, la barra inferior fija puede cubrir contenido al capturar la página completa.

### Posición de la barra y capturas de carga

- Al reducir la barra de 343 a 208 px y devolverla a 343 px, Tickets conservaba 36 px de desplazamiento y Análisis 75 px. Ocurrió tanto con Manrope disponible al inicio como al cargar después. En `189b2f33` y `0b7ea980`, `useCurrentOption` calcula la posición desde el origen, observa los cambios de ancho de las opciones y respeta el desplazamiento manual. El margen de 1 px distingue el redondeo del navegador al ampliar la página. Pasaron las 11 pruebas de pestañas y ambas barras volvieron a 0 px.
- En la primera comparación móvil, 8 de las 17 diferencias mostraban Órdenes antes de hidratarse. El formulario aún indicaba `data-page-ready="false"`. En `86cde812`, `screens.visual.ts` espera la preparación de la página cuando hay una barra visible y el estado requiere contenido cargado. Las ocho referencias pasaron intactas.
- Las otras nueve diferencias se repitieron con los mismos píxeles. En `1510d76e` se actualizaron solo las dos barras citadas y `configuracion-cuenta-transferencias` a 375 px en carga, error, lectura, normal, sin conexión, solo lectura y vacío. Ya están incluidas en los totales. Cinco pasadas de 245 casos móviles con barra dieron **1225/1225** sin reintentos.
- **Visual completo en `1510d76e`, 2576/2576**. Grupo 1, 859 al primer intento. Grupo 2, 856 al primero y tres al repetir (Transferencias, Ficha de usuario y Revisión de la ejecución). Grupo 3, 857 al primero y una al repetir (Plantilla Dashboard). En los cuatro casos de carga a 1280 px cambió el menú lateral. En Transferencias faltaba también el contador de avisos.
- En `1a4b5d0a`, la prueba de carga espera la medición del encabezado por el marco, la posición estable del menú y su opción activa visible cuando existe. Solo exige el resumen de avisos si hay campana y la demora simulada afecta a una consulta específica. Comprueba que siga visible el estado de carga. Se repitieron los 180 casos de carga de los cuatro anchos cinco veces, **900/900** sin reintentos ni actualizaciones. Esta última verificación cubrió todos los casos afectados por la espera.

### Vuelta visual final sobre `2a2eedb6`

Pasaron **2576/2576**, 2575 al primer intento. Los grupos 1 y 2 pasaron 859/859 cada uno. El grupo 3 pasó 858/858, con un reintento de Fundamentos · Contraste · Tema claro a 1440 px. La imagen pasó de 6770 a 7178 px de alto y Playwright agotó los 15 segundos antes de confirmar dos capturas consecutivas estables. La última captura de ese intento ya coincidía por SHA-256 con `fundamentos-contraste--normal--escritorio-amplio.png`. Se conservó la referencia. Todos los estados de carga pasaron al primer intento.

### Accesibilidad, mantenimiento y pendientes

- En 12 grupos, **2996/2996**. Pasaron 2993 al primer intento. En el grupo 1 se repitió la asignación desde ticket a 768 y 1280 px. En el 9 se repitió el reflujo de Suscripción en móvil y al 200 % porque coincidieron dos encabezados `h1` en `#main-content`.
- Se repitió el grupo 1 completo (250/250). La asignación desde ticket necesitó un segundo intento a 375, 768 y 1440 px. En ambas vueltas agotó los 15 s de espera de `data-work-orders-ready` en `work-order-flow.ts:32`. En la copia de `main` (`f0028485`) pasó lo mismo a 1440 px y el reintento tardó 11 s (244/244). En las tres vueltas, las ocho capturas de UXD-23 ocuparon los puestos 144 a 151 antes de las asignaciones. Los grupos duraron 25,2, 25,9 y 26,6 minutos respectivamente.
- Al aislar la asignación en cuatro anchos con trazas y sin reintentos, pasaron 20/20 en la rama, 20/20 en `main` y 20/20 con `next start` en la rama, sesión de prueba y API local de datos ficticios. La espera máxima del formulario fue de 3,63 s, 2,89 s y 0,80 s, respectivamente. Las trazas muestran tres documentos completos por recorrido, sin errores de consola ni recargas adicionales. En desarrollo se canceló una consulta de ticket al navegar. La intermitencia se reprodujo en el grupo largo con `next dev` en ambas ramas. Queda por determinar su causa.
- Se repitió el grupo 9 completo (249/249). Pasó el reflujo y necesitó un segundo intento UXD-40A, escenarios, teclado, comprobantes y alta sin Stripe (`uxd-40.spec.ts:73`). Tras pulsar Enter no apareció el diálogo con «no hay cobros reales» en 15 s. Los registros de las dos vueltas incluyen dos y cuatro errores de hidratación respectivamente en `demo-plan.tsx:62`, con «La archivada se excluye…» duplicado en el HTML del servidor. Queda pendiente investigar Suscripción en otro PR. No se ha establecido una relación causal entre estos hallazgos.
- Mantenimiento sin conexión, **18/18**. En `lifecycle.spec.ts:69`, el caso de reconexión tras cierre global pasó al repetir. Antes de comprobar la limpieza, el diagnóstico estaba vacío al recargar. Una posible causa es que «Guardado en este dispositivo» ya sea visible mientras se escribe. Queda pendiente comprobarlo en otro PR.
- `pnpm check` pasó con 1956 pruebas en 236 archivos, 102 pares de contraste y 66 componentes. El encargo local UXD-44 se formateó temporalmente y se restauró por hash. Con `ICE24_STORAGE_ORIGIN=http://127.0.0.1:54329`, la compilación completó 14/14 tareas, 11 en caché. No se repitió integración porque no usa este componente.
