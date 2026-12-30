# ADR-019 — Correo, mapas, antimalware y almacenamiento

- Estado: en revisión de costo y privacidad.
- Fecha: 18/08/2026.

## Proveedores seleccionados

| Capacidad | Proveedor | Decisión |
|---|---|---|
| Almacenamiento | Supabase Storage | Buckets privados separados para cuarentena, originales y derivados; políticas RLS, versionado lógico, ciclo de vida y URLs firmadas temporales |
| Antimalware | Pendiente de selección | El proveedor o servicio debe operar mediante adaptador, acceder sólo a cuarentena y mantener el archivo bloqueado ante fallo o timeout |
| Correo | Resend, iniciando en capa gratuita | Envío transaccional mediante adaptador, DKIM/SPF/DMARC, webhooks, rebotes y supresión; para archivos grandes se usa enlace temporal |
| Mapas | MapLibre GL JS y OpenFreeMap | Pin manual opcional en Sucursales, sin búsqueda ni geocodificación. PostgreSQL/PostGIS conserva reglas y zonas |

## Enmienda del 28/12/2026 · Sucursales

El [acuerdo de Dirección en #128](https://github.com/ice24vending/ICE24OS/issues/128)
elige la opción B. MapLibre GL JS 6.23.1 (BSD-3-Clause) permite arrastrar el pin
y mostrar los mosaicos vectoriales de OpenFreeMap con el estilo Liberty, sin clave
ni cuota de pago. El adaptador en la web privada se carga al pulsar «Mostrar mapa».
Así se evita descargar el motor o contactar al proveedor cuando basta la captura manual.

La instancia pública carece de garantía de servicio. Si falla, se pueden escribir
coordenadas o guardar la ubicación pendiente y asociar máquinas. El servicio recibe
la IP y la zona visible, que puede revelar la ubicación de la sucursal. El dominio
`tiles.openfreemap.org` responde a través de Cloudflare, que también puede recibir
la IP. Las respuestas incluyen encabezados para reportar errores de red (NEL)
a Cloudflare. El aviso de privacidad debe mencionar tanto a Cloudflare como
estos reportes. No se envían la dirección
ni el código postal. No se solicita la ubicación del dispositivo.

La demo usa datos ficticios. **Antes de usarlo con personas reales**, Dirección y
Legal deben aprobar el aviso de privacidad sobre este tratamiento y los terceros.
Fuera de la demo se activa al compilar con `ICE24_BRANCH_MAPS=1`. Para retirarlo,
quitar la variable y volver a compilar. Se preservan las coordenadas guardadas.

### Historial

El 18/08/2026 se eligió Mapbox en capa gratuita, con geocodificación y un puerto
sustituible. Se descartó Google Maps por la previsibilidad del costo inicial de
Mapbox. La decisión del 28/12/2026 sustituye esa selección.

## Presupuesto inicial

- El gasto fijo total de plataforma e integraciones no puede exceder **$2,000 MXN al mes** sin aprobación presupuestaria.
- Cada proveedor tendrá alertas y, cuando sea posible, cuotas duras; ninguna integración puede generar costo ilimitado.
- Resend, monitoreo y analítica comienzan en capas gratuitas compatibles.
- Supabase Storage y transferencia forman parte del tope de plataforma del ADR-015.
- La solución antimalware debe contar con estimación y aprobación antes de contratarse.

Las cifras son límites de control, no cotizaciones; se deben validar precios, impuestos, tipo de cambio y volumen real antes del alta.

## Alternativas descartadas

- Archivos dentro de PostgreSQL: contradice los invariantes de arquitectura.
- VirusTotal o una API que reutilice muestras: podría transferir archivos sensibles fuera del entorno controlado.
- SMTP genérico o servidor propio: pierde manejo consistente de reputación, rebotes y eventos.

## Riesgos

Supabase, Resend y OpenFreeMap pueden procesar datos fuera de México. Legal debe aprobar DPA, destinatarios, contenido mínimo, consentimiento y transferencias. El mecanismo antimalware requiere probar archivos limpios, infectados, comprimidos y fallos. Si el escáner no está disponible, el archivo permanece en cuarentena y ningún flujo lo consume.

Fuentes: TRD 17–20 y 80; ADR-015; `context/SaaS_Budget_Limits_Architecture.md`.
