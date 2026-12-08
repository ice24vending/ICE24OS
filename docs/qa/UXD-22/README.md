# UXD-22 · Resumen, Sucursales y Máquinas (parte 1)

Entrega en `claude/uxd-22-resumen-sucursales-maquinas`, desde `main` (`e573cb21`). El editor
único de máquina (un solo «Guardar cambios», con MFA, versión esperada, historial y auditoría)
es la parte 2 y queda fuera de este PR.

## Resultado

- **Regla común de vencimiento.** Vencida: actividad pendiente o en atención cuya fecha ya pasó.
  Próxima: su aviso configurado ya empezó y la fecha aún no llega. Sin aviso configurado no se
  inventa un plazo de siete días. API, demo, Resumen, ficha y filtro usan la misma regla.
- **Resumen.** «Máquinas que requieren atención» separa Urgentes y Próximas, con la causa de cada
  máquina y su enlace. Cada máquina aparece una sola vez.
- **Sucursales.** «Ver sucursal» visible en bloques, ficha a todo el ancho y máquinas con enlace.
  Datos y máquinas van lado a lado desde 1440 px.
- **Ficha de máquina.** Cifras de vencidas, próximas y tickets abiertos, cada una con enlace a su
  lista exacta. Frecuencias muestra el estado de cada actividad, en tarjetas.
- **Regreso.** La ficha vuelve a Resumen, a la sucursal o a la lista de donde se abrió.

## API

- `GET machines/attention` y `GET machines/:id/attention`.
- Filtro `due=overdue|upcoming` en las actividades programadas.

## Validación

- Pruebas unitarias: 1636 aprobadas. Integración: 232 aprobadas, 17 omitidas. Ambas se ejecutaron
  antes de los últimos ajustes de estilo; después se repitieron las 88 de equipo, máquinas y
  sucursales.
- Recorrido completo de `accessibility` y `maintenance`: 2242 aprobados y 58 fallas. Fueron 45
  capturas de referencia, 12 casos con cifras anteriores del demo y un desborde real de 15 px en
  Resumen con zoom al 200 %, ya corregido.
- Repetición con las capturas actualizadas: 2587 casos aprobados.
- Tras los ajustes finales de estilo: 1084 casos de máquinas y sucursales aprobados.
- Capturas revisadas por muestra, no una por una. La revisión llevó a corregir palabras partidas
  en Frecuencias y en la ficha de sucursal.

## Pendiente

- La regla común de la vista en bloques (`base.css`) anula su propia cuadrícula. Tickets y
  Frecuencias la corrigen en su pantalla; conviene arreglarla en el componente.

# Parte 2 · Editor único de máquina

Entrega en `claude/uxd-22-editor-maquina`, desde `main` (`8c4d84ab`).

## Resultado

- **Un solo «Editar»** en Datos generales para nombre, marca, estado operativo y sucursal, con un
  solo «Guardar cambios». Motivo y confirmación aparecen sólo al cambiar estado o sucursal.
- **Todo o nada.** `PATCH machines/:id` aplica los cambios en una transacción, con versión esperada
  e idempotencia. Si falla el traslado, tampoco se guarda lo demás. Cada cambio conserva su propio
  evento de historial y auditoría. Sin migraciones; los comandos separados siguen disponibles.
- **MFA** sólo si cambia la sucursal. Sin segundo factor, los demás campos se pueden editar.
- **Conflicto.** Se conserva el borrador. «Actualizar datos» trae la versión nueva y muestra el
  valor guardado junto a cada campo editado.
- **Acciones delicadas.** Retiro y transferencia van aparte, cada una con su confirmación. La
  tarjeta se oculta a quien no administra, salvo que la máquina tenga transferencias que pueda ver.
- **Frecuencias.** Se quitó el hueco bajo «Cambiar frecuencia».

## Validación

- Unitarias: 1640 aprobadas. Integración: 233 aprobadas, 17 omitidas.
- Navegador, casos relacionados con máquinas: 243 aprobados y 4 fallas. Dos eran capturas de la
  ficha, ya actualizadas, y dos un localizador de la prueba nueva, ya corregido; los 4 aprobaron al
  repetirlos. El recorrido completo de UI queda para el CI.
- Capturas revisadas por muestra, no una por una.
