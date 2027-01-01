# Navegación: deep links, regresar y cambios no guardados

TASK-F6-11 · [AppFlow §6.2–6.3 y §9.6](../../context/AppFlow.md#62-acceso-directo-y-deep-links) · complementa el [shell](shell.md), el [selector de contexto](../tasks/task-f6-08.md) y los [layouts](layouts.md).

## Deep links

Un enlace privado es la URL de la página. Si importa a qué cuenta o sucursal pertenece, lleva además `cuenta=<accountId>` y, opcionalmente, `sucursal=<branchId>`. «Copiar enlace» (`CopyLinkButton`) agrega la cuenta activa y quita el origen de «Regresar» (`desde`). El enlace no da ningún permiso por sí mismo.

| Situación al abrir el enlace                           | Resultado                                                                                                                                                                                             |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sin sesión                                             | Login con `?next=<ruta>` («Inicia sesión para abrir el enlace»). Con una cookie de sesión vencida, además `error=expired` («La sesión terminó»). En ambos casos se borra la cola local, como en F6-10 |
| Login con contraseña u OIDC                            | `next` viaja en el formulario o, en OIDC, dentro de la cookie firmada del flujo PKCE. Después: `/access/context?next=…`                                                                               |
| Sin contexto activo                                    | `/access/context?next=…`; al elegir la cuenta se abre exactamente la ruta del enlace                                                                                                                  |
| `cuenta` de otra de tus cuentas                        | «Abrir enlace»: dice de qué cuenta es y ofrece «Cambiar a …» (POST con CSRF; la API audita `CONTEXT_ACTIVATED`). No muestra la página hasta cambiar                                                   |
| `sucursal` a tu alcance, distinta de la activa         | Lo mismo, con «Cambiar a <sucursal>» (`/api/session-context/focus`; la API audita `CONTEXT_FOCUS_CHANGED`)                                                                                            |
| Cuenta o sucursal fuera de tu alcance, o que no existe | «No tienes acceso a este enlace»: el mismo texto en ambos casos, sin nombre ni metadatos                                                                                                              |
| No se pudieron cargar tus cuentas o sucursales         | Error con «vuelve a abrir el enlace»: ni cambia ni niega                                                                                                                                              |
| Sin `cuenta`, recurso de otra cuenta                   | Sin cambios: la API responde 403/404 en el contexto activo y la pantalla muestra «sin permiso» o «no encontrado» (F6-07, F5-15)                                                                       |

**Validación del destino (sin open redirects).** `safePath` acepta solo rutas internas: empiezan con `/`, no con `//` ni `/api/`, sin `\` ni caracteres de control (los parsers de URL quitan tabuladores y saltos de línea, así que `/\t/evil.test` se volvería `//evil.test`), y al resolverlas siguen en el mismo origen. `nextPath` además descarta `/` y `/access/…`. Cada ruta que usa `next` lo vuelve a validar: login, `authorize`, `callback`, `/access/context` y `/api/session-context`.

**Cómo llega la URL al layout.** Los layouts de Next no reciben la URL. `src/proxy.ts` copia ruta y query en el encabezado `x-ice24-requested-path`, y solo en páginas (no en `/api`, `/_next`, `/access` ni en archivos). El proxy no decide nada: el layout valida la ruta y la API, los permisos.

## Secciones y vistas

Para cambiar de sección usa la barra de Connect. `NavigationTabs` conserva los enlaces con
`aria-current` o los botones con `aria-pressed`. Para los paneles de una ficha, `Tabs` admite
íconos opcionales y navegación con flechas, Inicio y Fin. La barra blanca con borde muestra
la opción activa en azul con texto blanco y se desplaza por dentro en anchos reducidos.

Para cambiar la vista de los mismos datos (Tabla o Tarjetas) o filtrar su tipo (Tipo de
historial), usa un control segmentado. En la ficha de máquina, el título recibe el foco
inicial sin marco al cargar el documento. Los controles conservan su indicador de foco.

## Regresar

- `PageHeader` acepta `backHref` y dibuja «Regresar» arriba del título. `DetailLayout` y `WizardLayout` lo pasan tal cual.
- **Los filtros viven en la URL.** La lista de ejemplo guarda `q`, `ubicacion` y `pagina` en la query con `router.replace`, para que escribir no llene el historial. Un enlace compartido, «Regresar» y el botón atrás muestran la lista igual que estaba. Si el enlace nombra una página que ya no existe, se ajusta a la última.
- **Origen explícito.** La lista enlaza al detalle y al asistente con `desde=<ruta de la lista con su query>` (`withOrigin`); la página usa `backHref(desde, valorPorDefecto)`. Un `desde` externo se ignora.
- «Regresar» es un enlace normal: se puede abrir en otra pestaña y se recorre con teclado.

## Retorno con foco (UXD-00)

El ejemplo `/plantillas/lista?ejemplo=base` enlaza cada registro a
`/plantillas/detalle/[id]?desde=<lista con su consulta>`. Los filtros `q`, `ubicacion`,
`pagina` y la preferencia `vista` viajan juntos en `desde`. La página del detalle valida
ese origen con `backHref`; una ruta externa o inválida usa la lista predeterminada.

La primera celda de `Table` contiene un enlace real con `data-row-link` e identificador
estable `rowLinkId(registro.id)`. El resto de la fila amplía el clic sin agregar otra
parada de teclado. El detalle usa `ReturnLink` con ese mismo identificador y el nombre
de la lista, por ejemplo «Volver a máquinas».

Al activar ese enlace, `withReturnFocus` agrega el parámetro temporal `volverA`. El shell
espera el contenido de destino y llama a `resolveReturnFocus(main)`: consume el parámetro
sin cambiar el resto de la consulta y enfoca el enlace marcado dentro de ese `main`.
No interpreta el valor como selector ni permite enfocar controles fuera del contenido.
Si el registro ya no aparece por filtros, permisos o cambios de datos, enfoca el `h1` de
la lista. No enfoca primero el contenedor y después la fila.

El contrato del shell es genérico y se declara en `#main-content`, sin registrar rutas:

- `data-page-ready="false"` pospone el foco mientras la página hidrata sus controles;
  se cambia a `"true"` cuando están listos. Si se omite, no hay espera de hidratación.
  El shell también espera mientras `aria-busy="true"` o falta el `h1`.
- `data-page-breadcrumbs="true"` indica que la página aporta sus propias migas. El CSS
  del shell oculta las suyas desde el HTML inicial, sin esperar un efecto de React.
  Al retirar la señal o navegar a otra página, las migas del shell vuelven a mostrarse.

La espera de foco tiene un límite de **1 segundo**. Si no aparece el encabezado o no
termina la preparación, se enfoca `main` con `tabindex="-1"` y se consume el intento de
retorno. El temporizador y el observador se cancelan al enfocar, cambiar de ruta o
desmontar el shell; una carga tardía no roba el foco nuevamente. El detalle de registro
declara sus propias migas; la guía de `/plantillas` conserva las del shell alrededor
del ejemplo documentado. Un futuro detalle de Máquinas usa las mismas señales sin
modificar el shell.

Las demás transiciones de página mantienen el foco en el contenido principal. El shell
no agrega otra región viva para navegar: Next anuncia el título de destino. El alternador
Tabla/Tarjetas tiene su propio anuncio de elección, sin anunciar restauraciones o hidratación.
Los enlaces nativos conservan la navegación completa del navegador y no simulan un enlace
mediante un evento sobre una fila.

La sobrecabecera usa el grupo del destino registrado en el menú. Conserva también los
grupos existentes Inicio, Documentos, ICE24 y Demo, además de Operación, Administración y
Mi cuenta. La marca del menú sigue siendo ICE24 OS. Se resuelve el grupo aun cuando el
destino esté denegado o el servicio del menú no responda; esto no concede acceso ni muestra
acciones que el servidor haya omitido.

El ejemplo nuevo es de consulta: no agrega escrituras ni modifica los permisos de las
personas demo. Las pantallas previas de Plantillas y sus rutas siguen disponibles.

## Cambios no guardados

`useUnsavedChanges(dirty)` (`features/context/unsaved-changes.ts`) registra la pantalla. `UnsavedChangesGuard`, montado una vez en el layout de cuenta, pregunta con el `Dialog` de F6-03 (`alertdialog`, foco atrapado, Escape = quedarse):

| Al…                               | Qué pasa                                                                                                                                                                    |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pulsar un enlace interno          | «Tienes cambios sin guardar» → «Seguir editando» o «Descartar y salir». Se interceptan los clics en fase de captura, así que vale para cualquier `<a>` interno              |
| Botón atrás del navegador/celular | Mientras hay cambios, una entrada extra en el historial con la misma URL. Atrás vuelve a ella, la pantalla no cambia y pregunta; «Descartar y regresar» retrocede de verdad |
| Cambiar de cuenta o sucursal      | El selector de F6-08 confirma («Descartar y cambiar») y limpia el registro antes de cargar la nueva página                                                                  |
| Cerrar o recargar la pestaña      | Aviso propio del navegador (`beforeunload`)                                                                                                                                 |
| Terminar la sesión                | A la hora de `expiresAt` (la cookie no se renueva sola): «Tu sesión terminó», para que se copie lo necesario; «Iniciar sesión» vuelve a esta página                         |

No preguntan: los enlaces a otra pestaña o con tecla modificadora, las descargas, el ancla de la misma página y las pantallas sin cambios. «Iniciar sesión» del estado de sesión expirada (`ServiceState`) también incluye `next`.

Lo usan `ActionForm` (todas las ediciones auditables de configuración de equipos) y el flujo por pasos de ejemplo. Una pantalla nueva solo necesita `useUnsavedChanges(hayCambios)`.

## Pruebas

- Unitarias: `features/navigation/deep-links.test.tsx` (login con `next`, rutas inseguras, decisión de enlace, «sin permiso» igual para cuenta ajena o inexistente, pantalla «Abrir enlace», guard con enlace, atrás, `beforeunload` y fin de sesión); `features/context/{context.test.tsx,switch.test.ts}` (`safePath` endurecido, cambio de contexto que abre el enlace exacto); `server/session/session.test.ts` (`next` firmado en el flujo OIDC).
- Navegador: `tests/integration/ui-services.test.ts` «F6-11» (sin sesión → login con contraseña → contexto → misma URL con filtros; `next` externo ignorado; enlace de sucursal; enlace de otra cuenta con cambio auditado; «sin permiso» idéntico; 375 px) y `tests/integration/components-ui.test.ts` (cambios no guardados en la edición de frecuencias: enlace, atrás, recarga y fin de sesión).
- Galería (`pnpm ux:snapshots`): «Cambios no guardados», «Enlace de otra cuenta» y «Enlace sin permiso».
- UXD-00: `features/navigation/return-focus.test.tsx`, `use-view-preference.test.tsx` y
  `tests/e2e/accessibility/uxd-base-common.spec.ts` cubren filtros, enlace real, retorno a
  fila o título, foco ordinario y un anuncio de destino por transición. Los ejemplos
  visuales usan IDs `base-comun-*` y conservan las capturas anteriores como referencia.
