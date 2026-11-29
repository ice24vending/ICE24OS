# UXD-14 · Revisión de Perfil, trabajos, administración, mantenimiento y menú

Se abrieron individualmente las 25 capturas siguientes durante la revisión inicial. Las versiones finales conservan los mismos píxeles salvo Perfil a 1920, revisado de nuevo en [review-final.md](review-final.md). Los archivos definitivos se guardan en `tests/visual/__screenshots__/`.

El grupo y el título comparten borde izquierdo; a 1920 el marco completo está centrado junto a la barra lateral. Perfil mantiene el contenido de lectura a la izquierda. No se detectó desborde horizontal ni recorte causado por el marco. Mantenimiento conserva su calendario y comportamiento; en tableta algunas celdas envuelven texto.

| Captura                                | Resultado |
| -------------------------------------- | --------- |
| `uxd14-perfil--360.png`                | Conforme  |
| `uxd14-perfil--768.png`                | Conforme  |
| `uxd14-perfil--1280.png`               | Conforme  |
| `uxd14-perfil--1600.png`               | Conforme  |
| `uxd14-perfil--1920.png`               | Conforme  |
| `uxd14-trabajos--360.png`              | Conforme  |
| `uxd14-trabajos--768.png`              | Conforme  |
| `uxd14-trabajos--1280.png`             | Conforme  |
| `uxd14-trabajos--1600.png`             | Conforme  |
| `uxd14-trabajos--1920.png`             | Conforme  |
| `uxd14-administracion-ice24--360.png`  | Conforme  |
| `uxd14-administracion-ice24--768.png`  | Conforme  |
| `uxd14-administracion-ice24--1280.png` | Conforme  |
| `uxd14-administracion-ice24--1600.png` | Conforme  |
| `uxd14-administracion-ice24--1920.png` | Conforme  |
| `uxd14-maintenance--360.png`           | Conforme  |
| `uxd14-maintenance--768.png`           | Conforme  |
| `uxd14-maintenance--1280.png`          | Conforme  |
| `uxd14-maintenance--1600.png`          | Conforme  |
| `uxd14-maintenance--1920.png`          | Conforme  |
| `uxd14-menu--360.png`                  | Conforme  |
| `uxd14-menu--768.png`                  | Conforme  |
| `uxd14-menu--1280.png`                 | Conforme  |
| `uxd14-menu--1600.png`                 | Conforme  |
| `uxd14-menu--1920.png`                 | Conforme  |

En las capturas de menú, Documentos está después de Administración e ICE24 y antes de Mi cuenta. En 360 se conservan los cuatro destinos de la barra inferior: Resumen, Máquinas, Avisos y Archivos privados. En las capturas de página completa, los elementos fijos aparecen en la posición de su viewport.

También se revisaron individualmente las ocho capturas de `after/` y las ocho de `before/`: Resumen, lista de Sucursales, detalle de sucursal y menú, a 1600 y 1920. Las anteriores proceden de main `2eb2cf0`; los mismos datos demo y reloj fijo permiten comparar alineación, ancho de detalle, altura de gráficas y orden del menú.
