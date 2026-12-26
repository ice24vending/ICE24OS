# UXD-36B · Insumos y refacciones y pieza instalada

La consulta de Mantenimiento en `/maintenance/parts` reúne las líneas de la última ejecución cerrada
o corregida de cada orden vigente. «Buscar» acepta hasta 160 caracteres del nombre, código de pieza
o folio. La consulta ignora mayúsculas y trata `%`, `_` y `!` como caracteres literales. Se combina
con máquina, sucursal, día de ejecución y «Sólo instaladas». Los cambios se aplican de inmediato,
vuelven a la primera página y se guardan en la URL. El campo de texto espera 300 ms o la tecla
Intro. El panel se pliega en móvil, conserva el foco y permite quitar los filtros individualmente.
Una región de estado anuncia la actualización y el número de resultados de la página.
Cada folio abre la orden. Los borradores y las órdenes reabiertas o canceladas quedan fuera.
Una línea usada sin instalación, una pendiente de revisión y una aprobada se distinguen en la lista.
La vista requiere `maintenance.orders-read`. El servidor vuelve a aplicar `WORK_ORDER_SCOPE_SQL`
a resultados, opciones de filtros e historial de órdenes en la ficha.

En la demo de Hielo Polar, la OT-000005 contiene una lámpara aprobada con lote UV-26-04 y cinta
de sellado usada. La OT-000006 muestra un filtro pendiente de revisión. En la máquina
ICE24-MTY-0001, abrir Componentes y después «Ver detalle» de Lámpara ultravioleta de 40 W
permite consultar el lote y volver a la OT-000005. En la ejecución de OT-000004, el compresor
pertenece a la máquina y el filtro de agua aparece entre los otros compatibles. El condensador
se conserva en el catálogo y sólo es compatible con el tercer modelo. Son datos ficticios.

## Ajustes tras la prueba de la demo

- Órdenes y Tickets admiten «Buscar por folio» con hasta 80 caracteres. La API aplica la búsqueda
  parcial literal antes de paginar, dentro del alcance autorizado y junto con los demás filtros.
  Los cambios reinician el cursor. Descargadas consulta los paquetes locales. Los indicadores
  y las opciones de Tickets conservan el alcance que tenían antes de buscar.
- En ejecución, cierre, revisión y el editor sin conexión, el aviso de lectura explica por qué
  está bloqueado el formulario. Sólo indica «Iniciar orden» si la API habilita esa acción.
  Los campos deshabilitados usan los tonos grises del sistema. El motivo breve se repite junto
  a «Agregar refacción» y en la barra fija sin volver a anunciarse. Equipos y Reportar falla
  usan los mismos colores para los campos deshabilitados.
- Cada refacción tiene un número, su acción para quitarla y campos con etiquetas. Al agregar,
  el foco pasa al selector. Al quitar, vuelve al botón de alta. La selección del catálogo llena
  y bloquea el código y el nombre. Cambiar de componente desmarca la instalación. «Otra pieza»
  permite escribir los datos y explica por qué no puede marcarse instalada. Abrir una línea
  antigua sin vínculo conserva su contenido.
- La franja fija de la demo respeta la posición del logo con el menú expandido o contraído.
  En pantallas bajas la lista de destinos tiene desplazamiento propio.

## Contrato y publicación

1. Aplicar primero `20261225000100_uxd36b_installed_parts.sql`. Añade `executed_at` nullable sin
   modificar ejecuciones antiguas. La preparación de la tabla vacía es breve. El índice parcial
   de cierres y correcciones recorre el historial, por lo que conviene una ventana de baja escritura.
2. Publicar la API. `componentCatalogId` e `installed` son opcionales en cada línea. El técnico
   selecciona el componente y marca «Se instaló en el equipo». Sólo una marca explícita inicia
   una instalación. El contrato exige enlace al marcarla y el servidor valida cada enlace de la
   cuenta u oficial al guardar. Los paquetes de formato 1 y las operaciones anteriores siguen
   siendo válidos. El cierre en línea o sincronizado conserva la ejecución y deja la instalación
   pendiente hasta que se registre `review`. El catálogo de ejecución contiene componentes
   activos de la cuenta y oficiales compatibles con el modelo. Sin restricciones de modelo,
   el componente se ofrece en todas las máquinas. La ficha aplica el mismo criterio al agregar.
   La marca opcional `onMachine` identifica una configuración vigente y activa. Un enlace guardado
   que desaparece del catálogo se conserva como «No disponible». La aprobación vuelve a comprobar
   la compatibilidad y puede responder 409 si cambió el catálogo.
3. Publicar la web. El catálogo mínimo se incluye en la descarga únicamente al solicitar
   `includePartCatalog: true`. La web anterior recibe el paquete original. Si ya hay un borrador
   con el contrato ampliado, una descarga antigua responde 409 sin reservar la orden para evitar
   que ese cliente descarte los enlaces al editar. Actualizar la web antes de continuar con ese
   borrador. Los paquetes antiguos ya descargados permiten registrar consumos sin enlace.

La hora de cierre local viaja en `executedAt`. Si falta, es inválida, futura o anterior a la descarga,
se utiliza la hora de creación del cierre. La corrección conserva el instante del cierre que corrige.
La fecha de instalación y el filtro de fecha usan la zona de la sucursal.

## Historial e integridad

`maintenance.component_installation_movements` conserva cuenta, sucursal, máquina, orden, revisión,
ordinal de línea, lote, componente, fecha de instalación, acción, tipo, actor, instante y referencias
a las configuraciones previa, resultante y restaurada. La clave única agrupa orden, revisión, ordinal
y tipo. Los índices cubren la cronología del componente, la sucursal y la versión resultante.
La máquina se referencia sólo por ID para permitir transferencias. Las referencias a orden,
ejecución y sucursal incluyen la cuenta. RLS está habilitada, con acceso revocado a los roles del
navegador y sólo lectura e inserción para el rol de servicio. Los disparadores rechazan cambios,
borrado y truncado. Para revertir la publicación se retiran web y API en ese orden y se conserva el
historial. Después del primer uso se corrige hacia adelante.

La transacción bloquea orden, máquina y configuraciones por componente en orden estable. La aprobación
genera una versión por componente y un movimiento por línea. Conserva el modelo, activa el componente
y deja la garantía sin dato. El origen y los eventos de alta o activación se comparten con Equipos.
El consumidor de recálculo genera el calendario a partir de esos eventos. Un componente retirado
o incompatible impide la aprobación completa. Repetir la aprobación de la misma versión no duplica
movimientos ni configuraciones.

Corregir, resolver un conflicto como corrección, reabrir o cancelar añade reversiones. La solicitud de
corrección del técnico mantiene la instalación. Para restaurar la configuración se sigue la procedencia
de cada versión y se saltan las instalaciones ya revertidas. Se respetan las ediciones manuales y las
instalaciones posteriores. Si la orden creó el componente, sin otra instalación ni edición posterior
queda inactivo y sin fecha. La ficha reutiliza la tabla de UXD-36A y muestra los movimientos autorizados
con fecha, lote y enlace al folio junto al historial de configuración. La transferencia mantiene las
versiones técnicas y oculta los movimientos y folios del propietario anterior.

## Acento de familia

Los ocho pares de color de `packages/ui/src/tokens` se aplican sólo al cuadro del ícono de la tabla
de máquina. La familia queda al lado con texto normal, también en móvil. Se reutilizan los neutros
700 y 100 y el tono informativo 800. El catálogo de componentes conserva su presentación.
Los ocho pares participan en la comprobación de contraste de gráficos significativos.

## Verificación local de la entrega inicial

- `pnpm check` pasó 1,892 pruebas en 234 archivos. El control de contraste verificó 96 pares y
  el de colores no encontró literales en los 412 archivos examinados.
- La selección de contratos, ejecución, consulta, sincronización y equipos pasó 285 pruebas en
  49 archivos.
- La integración dirigida de órdenes pasó 64 casos. Los dos criterios que requieren navegador
  se ejecutan en la suite completa. Se utilizó PostgreSQL 17 en un contenedor local aislado
  con el puerto 54329. La prueba comprueba el puerto antes de ejecutar la migración.
- La prueba de calendario recorre el evento de equipo, el outbox, el consumidor de recálculo y
  el worker hasta encontrar una actividad pendiente del componente nuevo. Los demás casos cubren
  los dos órdenes de reversión, varias líneas del mismo componente, correcciones sincronizadas,
  reintentos, aprobaciones concurrentes, ediciones manuales y visibilidad tras la transferencia.
  La prueba de RLS también usa el rol de navegador con un permiso temporal dentro de una
  transacción que se revierte.
- Las cuatro pruebas dirigidas de Playwright y axe pasaron a 375 y 1280 px. Comprueban el filtro
  de instaladas y la navegación por folio desde Insumos y desde el detalle de la ficha.
- La primera integración completa falló en 18 pruebas de navegador con la compilación local
  previa. Tras recompilar con `pnpm build` (14 tareas correctas), `pnpm test:integration`
  con `ICE24_BROWSER_TESTS=1` pasó las 281 pruebas de 24 archivos, incluidos los criterios
  de cierre y sincronización sin conexión. La segunda verificación tras el ajuste de la tabla
  volvió a pasar las 281 pruebas. El puerto de las pruebas de órdenes fue el 54329.
  Se restauraron por ruta las 14 imágenes de la fase 5 y las 6 de la fase 6 generadas por la
  integración. Git confirmó que `docs/qa/phase-5/evidence/` y `docs/qa/phase-6/evidence/`
  quedaron sin cambios.

## Referencias visuales

En `ice24-uxd36b`, con `mcr.microsoft.com/playwright:v1.62.1-noble`, pasaron 2,746 pruebas
con `--update-snapshots=all`. También pasaron los 20 estados de Insumos al repetir la generación
tras agrupar cantidad y lote, máquina y sucursal, y folio y fecha para facilitar la lectura
en tableta. Se revisaron las 2,750 referencias. De 709 diferencias se restauraron por ruta
362 ajenas al encargo y se conservaron 347 imágenes (315 actualizadas y 32 nuevas).

| Motivo                                                                                                                                    | Capturas |
| ----------------------------------------------------------------------------------------------------------------------------------------- | -------: |
| Menú de Mantenimiento desplegado en escritorio según el rol, incluidas las vistas de ayuda, órdenes, tickets, calendario y sincronización |      253 |
| Menú sin conexión en la cola local y el editor de la orden descargada a 768, 1280 y 1440 px                                               |        6 |
| Revisión con la pieza de demostración en `ui-wo-04`                                                                                       |       28 |
| Cuadro de color por familia en `machine-record-components`                                                                                |       20 |
| Tokens y contrastes de las ocho familias en `fundamentos-semanticos` y `fundamentos-contraste`                                            |        8 |
| Insumos en estado normal, vacío, lectura, error y sin conexión                                                                            |       20 |
| Detalle con instalación, ejecución con casilla marcada y revisión pendiente                                                               |       12 |

La pantalla y los tres recorridos nuevos tienen referencias a 375, 768, 1280 y 1440 px.
La prueba de teclado comprueba ahora también la parada de Tab en Insumos. La comparación detectó
que el menú sin conexión aparece tanto en la cola como en el editor. Las seis referencias de ese
menú proceden de la misma regeneración completa.

La comparación final con `--update-snapshots=none` verificó los 40 archivos de código y las 2,750
referencias antes de ejecutar los 5,504 casos. El proceso terminó con código 0 en 52.9 minutos.
Playwright informó de 5,503 casos correctos al primer intento y uno inestable que pasó al reintentar.
El desglose fue de 18 casos de mantenimiento sin conexión, 163 de mantenimiento, 2,747 de
accesibilidad y 2,576 visuales. La carga del detalle de cuenta de Administración a 1280 px
requirió el reintento tanto en la comparación intermedia como en la final. Se conservó su referencia
original. No se modificaron las tolerancias, los plazos, los reintentos ni la cobertura.

## Verificación de los ajustes del 25 de diciembre

- `pnpm check` aprobó 1,910 pruebas de 234 archivos, las 23 tareas de tipos y la revisión de
  rutas. Validó 14 espacios de trabajo, 96 pares de contraste y 64 componentes. No encontró
  colores literales en los 413 archivos revisados.
- La selección de contratos, equipos, órdenes, tickets y sincronización pasó 340 pruebas de
  52 archivos. Las pruebas dirigidas de integración de Órdenes y Tickets pasaron 83 casos de
  dos archivos. Los otros dos requieren navegador y se ejecutaron en la suite completa.
- La integración completa con `ICE24_BROWSER_TESTS=1` y PostgreSQL local en el puerto 54329
  pasó 283 pruebas de 24 archivos tras recompilar la web y el editor sin conexión. Se ejecutó
  en una copia temporal para aislar los archivos generados por Next y las 20 imágenes de prueba
  de las fases 5 y 6. La segunda compilación y ejecución con el ajuste de ancho de los filtros
  volvió a pasar las 283 pruebas. Sus directorios de evidencia en el repositorio quedaron intactos.
- La primera prueba dirigida de Playwright detectó que el filtro de instaladas volvía a su valor
  anterior mientras llegaba la respuesta. Se actualizó el estado local durante la transición y se
  verificaron los grupos del selector en sus elementos HTML nativos. Pasaron los 25 recorridos de
  UXD-36B y UXD-21, incluidos axe a 375 y 1280 px y el menú de la demo a 1280 × 510 px.
- En el contenedor oficial de Playwright 1.62.1, la regeneración con `--update-snapshots=all`
  pasó 2,746 pruebas y exportó 2,750 imágenes. La revisión visual mostró que el formulario de
  Insumos heredaba el ancho máximo de un solo campo. Se ajustó su distribución y se cubrió la
  alineación en escritorio. Las dos comprobaciones de las 20 vistas de Insumos pasaron.
- La primera comparación completa pasó 5,508 de 5,509 casos. La referencia de Administración
  en carga a 1280 px se había tomado antes de que el menú mostrara el último destino. Los dos
  intentos produjeron la misma imagen con el destino visible. En esa pantalla y en el detalle
  de cuenta ahora se comprueba que el enlace activo está entero dentro del menú durante la carga,
  antes de medir y capturar. La regeneración de ambos casos pasó y la nueva imagen de Administración
  coincidió byte a byte con los dos intentos anteriores.
- Se conservaron 271 imágenes y se repusieron 442 por ruta explícita. Las otras 2,037 eran
  idénticas. Se descartaron variaciones de carga, renderizado y recortes mínimos en los bordes.

| Cambio visible                                                              | Imágenes |
| --------------------------------------------------------------------------- | -------: |
| Consulta y filtros de Insumos                                               |       12 |
| Filtro de órdenes, tablero, ayuda, seguimiento y vista previa de descarga   |       50 |
| Búsqueda en Tickets                                                         |       39 |
| Campo deshabilitado de Reportar falla                                       |       30 |
| Ejecución, cierre, revisión, editor sin conexión, firma y dictado           |      124 |
| Menú de la demo desplazado para mostrar el destino activo en Administración |       16 |

La comparación definitiva con `--update-snapshots=none` verificó los 40 archivos de código y
las 2,750 imágenes antes de ejecutar 5,509 casos. Terminó con código 0 en 54.6 minutos. Pasaron
5,508 al primer intento. El caso de UXD-40A sobre comprobantes y alta sin Stripe pasó en el
reintento previsto tras no encontrar el diálogo en el primer intento. Por proyecto se completaron
18 casos de mantenimiento sin conexión, 163 de mantenimiento, 2,752 de accesibilidad y
2,576 visuales. Las dos pantallas de Administración pasaron a 1280 px en accesibilidad y en
comparación visual. Se mantuvieron las tolerancias, plazos, reintentos y cobertura existentes.
