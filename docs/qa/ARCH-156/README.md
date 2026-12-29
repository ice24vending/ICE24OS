# #156 · Búsqueda de archivos privados

Con 50 000 archivos, PostgreSQL integraba el CTE y evaluaba `files.file_visible` en
el recorrido del índice. Descartaba 10 000 filas por permisos antes de probar el nombre
en las 40 000 restantes. El recorrido consumía 11 584 ms de los 12 012 ms totales.

`listFiles` mantiene la cuenta y el cursor en el recorrido por índice. Un `CASE` exige que
coincidan estado, nombre, tipo y alcance antes de llamar a `files.file_visible`. PostgreSQL
sigue comprobando la cuenta y **todos** los vínculos. El límite de 26 filas visibles conserva
el orden por fecha e identificador descendentes y permite calcular el cursor sin contar
coincidencias ocultas.

## Tiempos de ejecución en milisegundos

| Consulta                           | 5 000 antes | 5 000 después | 50 000 antes | 50 000 después |
| ---------------------------------- | ----------: | ------------: | -----------: | -------------: |
| Sin filtros                        |      11,213 |        11,321 |       11,676 |         11,812 |
| Nombre ausente (`zzz`)             |   1 331,078 |        19,736 |   12 012,259 |        205,522 |
| Nombre (`escaso`, 6 de 8 visibles) |   1 156,069 |        27,290 |   12 649,304 |        205,914 |
| PDF (7 de 8 visibles)              |   1 205,506 |        19,846 |   12 644,321 |        163,923 |
| Alcance de máquina                 |      34,321 |        15,327 |       43,175 |         10,886 |
| Auditoría (`zzz`)                  |       3,860 |         3,478 |       34,338 |         26,199 |

PostgreSQL 17.12 local, base `7e537247`, esquema de integración de Archivos con el índice
`file_objects_account_cursor`. Cada cuenta ficticia tenía dos sucursales con una máquina
cada una, un evento por archivo y el 25 % de archivos asociados a máquinas. El usuario
podía consultar una sucursal (80 % de los archivos). Página de 25, misma base y parámetros.
`EXPLAIN (ANALYZE, BUFFERS)` de la segunda ejecución. Para la lista sin filtros se usó la
mediana de 51 pares alternados tras calentar la conexión (`mediana`). Se incluye también
la medición inicial de cinco ejecuciones (`lista`).

## Planes [antes](antes.txt) y [después](despues.txt)

- Sin filtros se conserva el mismo plan. El índice entrega 26 filas visibles de 32 examinadas
  con 616 y 617 accesos a búfer respectivamente en ambas versiones. La diferencia entre
  medianas queda dentro de la variación de las ejecuciones.
- Por nombre o tipo, el `CASE` se evalúa tras unir versiones y sesiones. Con 50 000 archivos
  y nombre ausente aún se recorren las 50 000 filas, pero se evitan todas las llamadas a
  visibilidad. Los aciertos de búfer bajan de 860 278 a 371 186. Por alcance, el `CASE`
  filtra el vínculo original antes de comprobar permisos.
- Auditoría conserva el recorrido por mapa de bits en la cuenta pequeña y el secuencial
  en la grande. Su consulta no cambió.
