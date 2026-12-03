# UXD-19 · Legibilidad, archivos, fechas y ajuste de Perfil

Rama `codex/uxd-19-ajustes-integrales`, desde `main` en
`4582ed5e` (UXD-16 #98, UXD-15 #99, UXD-17 #100 y UXD-18 #101 ya integrados). Ejecutado por
Claude en tres fases con commits separados. Diagnóstico de referencia (solo lectura):
`docs/qa/revision-jefes-2026-12/README.md` en `76dc126`; sus capturas «antes» se citan, no se
importan.

Los cambios locales previos en `apps/private-web/next-env.d.ts` y `apps/private-web/public/sw.js`
(artefactos de `next dev`) siguen sin incorporarse.

## Fase A · Identidad de archivos y fechas (N6/N7)

**Archivos: identidad del recurso (N6).** Antes, `resourceLabel` recortaba el UUID a ocho
caracteres: todas las máquinas del demo decían «Máquina c0000000».

- `FileObject` agrega `relatedResourceName?` (aditivo). La API lo resuelve **en la misma consulta**
  de lista y de detalle (subconsulta por clave primaria, sin N+1) y solo dentro de la cuenta del
  archivo (`account_id = f.account_id`). Máquina: `folio · nombre interno` (o solo folio);
  sucursal: su nombre; cuenta: su nombre.
- Sin recurso, o si un vínculo apuntara fuera de la cuenta, el campo se omite y la pantalla dice
  «Máquina no disponible». No se inventa identidad. El ID completo queda en Detalles como dato de
  soporte; IDs, relaciones, permisos de descarga y auditoría no cambian.
- Cada página trae sus propios nombres: no se usa la primera página de un selector como catálogo.
  El recurso de un enlace profundo (`?resourceType&resourceId`) toma el nombre de datos autorizados
  (sucursales o archivos listados) y, si no lo hay, lo dice («del enlace (nombre no disponible)»).

**Fechas de carga (N7).** `FilePage` agrega `timeZone?` (zona IANA de la cuenta). «Cargado» se
muestra en esa zona con el helper de UXD-18 (`formatOperationalDate`) y su nombre; debajo queda
«Cargado (UTC, soporte)». Sin zona se conserva UTC explícito.

**Auditoría (N7).** Antes, las filas usaban la zona de cada evento y Desde/Hasta eran días UTC
construidos en el navegador (`T00:00Z`–`T23:59:59.999999Z`).

- Contrato: `fromDate`/`toDate` (días civiles válidos, inclusivos) y `timeZone` (opcional, solo
  para el ámbito global). La página devuelve `timeZone`: la zona con la que se leyó y filtró.
- API: convierte cada día a `[medianoche local, medianoche del día siguiente)` con
  `date::timestamp at time zone zona` en PostgreSQL. Así los días con cambio de horario duran 23
  o 25 horas y el fin es exclusivo, sin perder microsegundos. `from`/`to` instantáneos siguen
  aceptándose.
- Ámbito de cuenta: zona de la cuenta. Sin zona configurada se usa **UTC rotulado** («Fechas y
  filtros en UTC»), no CDMX inventado (política de UXD-18). Ámbito global ICE24: UTC salvo zona
  elegida. No se deriva el rango de la zona del primer evento.
- Pantalla: la columna «Fecha» usa la zona de lectura; el título conserva la zona original del
  evento. Una nota bajo los filtros («Fechas y filtros en la zona de la cuenta: Ciudad de México
  (America/Mexico_City)») describe Desde/Hasta (`aria-describedby`). El detalle conserva fecha
  local del evento, su zona y UTC. URL, cursores, orden estable y retorno desde el detalle no
  cambian (siguen usando fechas civiles en la URL).

## Fase B · Legibilidad y controles

| Hallazgo                     | Antes                                                                                  | Ahora                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **N3** Frecuencias a 768     | Acciones y aviso en una sexta columna: 54 px para el texto y filas de ~693 px.         | En **Editar**, cada actividad es una tarjeta (`Table view="bloques"`) con frecuencia de fábrica/ajustada, origen, aviso de garantía (y fecha de aceptación) y los formularios a todo el ancho de la tarjeta. Lectura conserva la tabla comparativa. No se redujo la fuente.                                                                                                                                                                                    |
| **N12** Usuarios a 768       | `overflow-wrap: anywhere` partía palabras («Administr-ador», «Despacha-dora»).         | Palabras completas en la tabla (desde 48rem), corte natural del correo antes de «@» (`<wbr>`) y relleno lateral de tableta en las tablas de Configuración. Las tarjetas móviles mantienen el corte libre para correos largos a 375 px.                                                                                                                                                                                                                         |
| **N12** Transferencias a 768 | «Cancelar» inicialmente recortado por el scroll local.                                 | Con el relleno de tableta la tabla cabe y «Cancelar» queda visible y enfocable sin desplazar.                                                                                                                                                                                                                                                                                                                                                                  |
| **N10** Sucursal             | Título de tarjeta y caption visibles con el mismo texto.                               | Caption oculto visualmente (`captionHidden`); la tabla conserva su nombre accesible.                                                                                                                                                                                                                                                                                                                                                                           |
| **N4** Ficha · Editar        | Borde de campos `--color-border-default` (#C2CAD2, 1.65:1).                            | `--color-border-control` (#71808F, 4.04:1), el de `.ids-input`. Solo inputs/selects/textarea de la ficha; los bordes decorativos no cambian.                                                                                                                                                                                                                                                                                                                   |
| **B** Máquinas 1280          | El contenedor (992 px) bajo el umbral de 1024 cambiaba a tarjetas con «Lista» marcado. | Umbral 960 px: a 1280/1440 la tabla de siete columnas se mantiene, con anchos medidos para que encabezados y celdas corten solo entre palabras («mantenimiento» completo) y las etiquetas de estado no invadan la columna vecina. A 768 la tabla encimaba etiquetas (medido), así que pasa a tarjetas **y lo dice**: «Lista en formato compacto…». Orden, enlaces y preferencia se conservan al redimensionar. La misma nota se agregó a Sucursales y Tickets. |
| **C** Solicitudes            | Input nativo «Choose File / No file chosen» según el idioma del navegador.             | `FilePicker` de Archivos (nuevas props `label` y `name`): «Seleccionar archivo», nombre elegido, formatos y límite visibles. Sin archivo, el envío dice en español qué falta y enfoca el botón (el input oculto no muestra su burbuja en inglés). Se corrigió una regla de Configuración que ensanchaba inputs ocultos.                                                                                                                                        |
| **10** Componentes           | `<select>` nativo a 13.33 px y bloques poco separados.                                 | `Select` común (16 px, 44 px de alto) y separación por bloques con línea sutil. Tarjetas, etiquetas grises y valores semibold se conservan.                                                                                                                                                                                                                                                                                                                    |

## Fase C · Perfil

`PageWidth variant="reading"` (960 px) se sustituyó por el ancho del marco común. Desde 70rem de
contenido (ventanas de 1440 y 1920 px) una consulta de contenedor reparte las tarjetas en tres
pistas **en el mismo orden que el DOM y el foco**: Datos | Rol | MFA (auxiliar), y debajo Sesiones
(tres cuartos del ancho, con espacio para dispositivo, fecha y acción) | Actividad. A 1280 px se
mantiene el apilado, ahora con el ancho del marco (las baselines de escritorio cambian por eso); a
390/768 px y con zoom del 200 % la distribución no cambia. Permisos,
confirmaciones de cierre y flujo de MFA no se tocaron.

## Capturas clave

Antes (diagnóstico `76dc126`) y después, demo Dueño, Hielo Polar del Norte / Laura Méndez, reloj
fijo `2026-10-20T16:00Z`, entorno oficial de Playwright:

| Captura                                                               | Qué muestra                                                                      |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| [01 · N3 Frecuencias 768](capturas/01-n3-frecuencias-768.png)         | Columna de acciones de 54 px → tarjetas con formularios y aviso a todo el ancho. |
| [02 · N12 Usuarios 768](capturas/02-n12-usuarios-768.png)             | Palabras partidas → palabras completas; correo corta antes de «@».               |
| [03 · N12 Transferencias 768](capturas/03-n12-transferencias-768.png) | «Cancelar» completo y visible.                                                   |
| [04 · N10 Sucursal 768](capturas/04-n10-sucursal-768.png)             | Sin encabezado repetido en las tablas.                                           |
| [05 · B Máquinas 1280](capturas/05-b-maquinas-1280.png)               | «Lista» vuelve a ser tabla a 1280.                                               |
| [06 · C Solicitudes 768](capturas/06-c-solicitudes-768.png)           | «Choose File» → selector en español con formatos y límite.                       |
| [07 · 10 Componentes 1440](capturas/07-10-componentes-1440.png)       | `Select` común y bloques separados.                                              |
| [08 · Perfil 1920](capturas/08-perfil-1920.png)                       | Columna de 960 px → ancho del marco en tres pistas.                              |
| [09 · N6 Archivos 1280](capturas/09-n6-archivos-1280.png)             | «Máquina ICE24-MTY-0003 · …» en vez de «Máquina c0000000».                       |
| [10 · N7 Auditoría 1280](capturas/10-n7-auditoria-1280.png)           | Nota de zona de lectura y fechas en la zona de la cuenta.                        |
| [11 · N4 Ficha · Editar 1280](capturas/11-n4-ficha-editar-1280.png)   | Campos con borde de control.                                                     |
| [12 · Perfil 1440](capturas/12-perfil-1440.png)                       | Distribución en 1440.                                                            |

12 PNG explicativos (límite 15). Las baselines obligatorias se regeneraron en el contenedor oficial
(`node scripts/ui-quality/run.mjs -u`) y se versionan en `tests/visual/__screenshots__`.

## Pruebas

| Comprobación                                                           | Resultado                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `prettier --check .`                                                   | Sin diferencias                                                                                                                                                                                                                                                                                                                                                                                                    |
| `eslint . --max-warnings 0`                                            | Sin avisos                                                                                                                                                                                                                                                                                                                                                                                                         |
| `turbo run typecheck`                                                  | 23/23 tareas                                                                                                                                                                                                                                                                                                                                                                                                       |
| `tsc -p tsconfig.review.json`                                          | Sin errores                                                                                                                                                                                                                                                                                                                                                                                                        |
| `vitest run` (unitarias)                                               | 204 archivos, 1 562 pruebas OK                                                                                                                                                                                                                                                                                                                                                                                     |
| Integración `files` y `audit` (Testcontainers, PostgreSQL)             | 22 OK; 2 de navegador omitidas en local (corren en CI)                                                                                                                                                                                                                                                                                                                                                             |
| Puerta UI completa en Docker (`run.mjs`, accesibilidad + visual + e2e) | 4 727 OK, 2 intermitentes ajenas (UXD-13 «trabajos conserva filtros», UXD-01 «escenario en panel Demo»: `main` duplicado durante la transición de ruta; pasaron al reintento), 0 fallos                                                                                                                                                                                                                            |
| Pruebas nuevas UXD-19                                                  | `uxd-integral-adjustments.spec.ts` (N3, N4, N12, C con navegador en inglés, N6/N7 Archivos, N7 Auditoría, N10, Componentes); prueba B en `uxd-machines.spec.ts`; distribución de Perfil en `profile.spec.ts`; N6/N7 en `files.test.ts`/`audit.test.ts` de integración (mismo prefijo de UUID, vínculo de otra cuenta, cursor, borde de día y de mes, día de 23 h en Nueva York, cuenta sin zona) y unitarias de UI |

No se redujo cobertura, tolerancias ni reglas de `docs/qa/phase-6/ui-quality.md`.

Baselines regeneradas (241), todas atribuibles a este cambio: Archivos y Selector de contexto (que se
fotografía sobre Archivos) por los nombres de N6; Auditoría (nota de zona y columna «Fecha»);
Máquinas, Sucursales y Tickets en móvil/tableta (nota de formato compacto); Frecuencias y Ficha ·
Editar (N3, N4); Configuración de cuenta (Usuarios, Transferencias, Modelo, Componentes); Detalle de
sucursal (N10) y Perfil. Las pantallas de Administración ICE24 en tableta cambian solo el relleno
lateral de sus tablas, porque comparten el marco de Configuración (`.equipment-shell`).

## Limitaciones y pendientes

- Las baselines regeneradas no acreditan el diseño: falta la aprobación UX prevista antes de
  integrar.
- En Archivos a 1280, «Consultar estado» ocupa dos líneas: los nombres reales ocupan más que el
  UUID recortado y UXD-14 ya permite partir esos botones (`files.css`). No se cambió.
- Los campos de fecha de Auditoría muestran el formato del navegador (`mm/dd/yyyy` en el entorno de
  pruebas) y conservan el borde decorativo; quedó fuera del alcance.
- El nombre de máquina en Archivos se verificó en integración insertando máquinas con
  `session_replication_role=replica` (sin el resto de su ficha).
- El espacio vertical bajo cada «Cambiar frecuencia…» cerrado es el estilo previo de
  `.equipment-editor`; no se cambió.
- No se agregó un selector de zona para el ámbito global de Auditoría: la API ya acepta `timeZone`,
  pero la pantalla conserva UTC explícito.
- Recorridos con lector de pantalla (NVDA/TalkBack) no realizados en este paso; se comprobaron
  nombres accesibles, foco y axe en las pruebas automáticas.

### Tareas abiertas separadas (no resueltas aquí)

1. **Calendario de ficha con más de 100 actividades.**
   `features/machines/machine-activity.tsx` pide `maintenance/activities?machineId=…&limit=100` una
   sola vez. _Reproducción:_ una máquina con más de 100 actividades en el horizonte. _Impacto:_ el
   calendario omite en silencio las posteriores. _Aceptación:_ se recorren las páginas (o se consulta
   por rango visible) hasta `nextCursor = null`, se indica la carga parcial si se corta, y una
   prueba con 101+ actividades muestra la última.
2. **«Hoy» con sucursales en zonas distintas.** La API filtra `today` con la zona de cada sucursal,
   pero la ficha marca el día actual con `America/Mexico_City` fijo. _Reproducción:_ cuenta con una
   sucursal en `America/Tijuana`, entre las 22:00 y la medianoche de CDMX. _Impacto:_ el calendario
   resalta un día distinto al que usa el filtro. _Aceptación:_ el «hoy» de cada vista usa la zona de
   la sucursal (o la de la cuenta, rotulada), con una prueba de reloj fijo en ambas zonas.
