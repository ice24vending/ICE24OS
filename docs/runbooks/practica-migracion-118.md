# Práctica local — Migración del #118 antes que la API

Práctica del issue #142, hecha el 17/12/2026 en una base local vacía. **No se tocó ningún entorno remoto:** ni Supabase remoto, ni staging, ni producción.

## Qué se quería comprobar

El #118 trae la migración `20261214000100_uxd29_maintenance_component_names.sql` y una API que usa la columna nueva `component_name`. La práctica muestra qué pasa si la API nueva se usa antes que la migración, y que funciona al aplicarla.

## Qué cambia la migración

Comparé la migración con la anterior que define la misma vista:

```powershell
code --diff supabase\migrations\20261201000100_uxd16_maintenance_assignee_names.sql supabase\migrations\20261214000100_uxd29_maintenance_component_names.sql
```

- **Cambia:** la vista `maintenance.scheduled_activity_read` agrega al final la columna `component_name`. El nombre sale de `equipment.catalog_entries`, con un `left join` por el componente de la actividad.
- **No cambia:** las demás columnas, los datos guardados y los permisos.

## Preparación

Se necesita Docker activo, Supabase local iniciado (`pnpm local:infra`) y una base que **todavía no tenga** la migración del #118. La mía se había quedado en `20261024000100`. Para ver en cuál está la base:

```powershell
pnpm exec supabase migration list --local
```

Todos los comandos se ejecutan desde la carpeta principal del proyecto. **Siempre se usa `--local`, nunca `--linked`.**

## Procedimiento

### 1. Copiar el proyecto como estaba antes del #118

El comando de migraciones aplica todos los archivos que encuentra. Por eso se usa una copia que no tiene el archivo nuevo.

```powershell
$practica = "<carpeta-para-la-copia>\practica-142"
git worktree add --detach $practica 86414a68
dir $practica\supabase\migrations | Select-Object -Last 2 Name
```

**Verificar:** el último archivo es `20261201000100_uxd16_maintenance_assignee_names.sql`.

### 2. Aplicar las migraciones anteriores

La configuración busca `signing_keys.json`, que guarda claves privadas y no está en Git. No se debe copiar: basta con desactivar esa línea, sólo en la copia.

```powershell
$cfg = "$practica\supabase\config.toml"
(Get-Content $cfg) -replace '^signing_keys_path', '# signing_keys_path' | Set-Content $cfg
pnpm exec supabase migration up --local --workdir $practica
```

**Verificar:** la última migración aplicada es la de UXD-16.

```text
Applying migration 20261127000100_file_objects_cursor_index.sql...
Applying migration 20261201000100_uxd16_maintenance_assignee_names.sql...
Local database is up to date.
```

### 3. Consultar con la API nueva, sin la migración

El script del anexo ejecuta la consulta real de Mantenimiento de la API. Sólo lee. Antes hay que poner en `DATABASE_URL` la dirección de la base **local**, sin publicarla.

```powershell
pnpm exec tsx tmp\practica-142.ts
```

**Resultado sin la migración:**

```text
FALLA: 42703 · column "component_name" does not exist
```

Después guardé los permisos de la vista:

```powershell
docker exec supabase_db_ice24-os psql -U postgres -d postgres -c "\dp maintenance.scheduled_activity_read"
```

```text
postgres=arwdDxtm/postgres
service_role=r/postgres
```

`service_role` sólo puede leer la vista. `anon` y `authenticated` no tienen acceso directo.

### 4. Aplicar la migración del #118

Ahora se ejecuta sin `--workdir`, porque la carpeta principal sí tiene el archivo nuevo.

```powershell
pnpm exec supabase migration up --local
```

**Verificar:** se aplica una sola migración.

```text
Applying migration 20261214000100_uxd29_maintenance_component_names.sql...
Local database is up to date.
```

### 5. Consultar otra vez, con la migración

```powershell
pnpm exec tsx tmp\practica-142.ts
docker exec supabase_db_ice24-os psql -U postgres -d postgres -c "\d maintenance.scheduled_activity_read" -c "\dp maintenance.scheduled_activity_read"
```

**Resultado con la migración:**

```text
OK: la API respondió. Actividades: 0
```

Son 0 actividades porque la base está vacía.

| Comprobación         | Sin la migración                                | Con la migración |
| -------------------- | ----------------------------------------------- | ---------------- |
| Consulta de la API   | Falla con `42703`                               | Responde         |
| Última columna       | `assignee_name`                                 | `component_name` |
| Permisos de la vista | `postgres`: todos; `service_role`: sólo lectura | Iguales          |

## Por qué la migración va antes que la API

La API anterior funciona con la columna o sin ella, porque nunca la pide. La API nueva falla si la columna todavía no existe y funciona después de la migración. Si se aplica primero la migración, en ningún momento queda la API pidiendo algo que la base no tiene.

| API      | Base sin la columna | Base con la columna |
| -------- | ------------------- | ------------------- |
| Anterior | Funciona            | Funciona            |
| Nueva    | **Falla**           | Funciona            |

El error es engañoso: sólo falla lo que usa esa consulta en Mantenimiento. El resto del sistema abre normal.

## Qué hacer si la API nueva falla

1. Leer el error antes de decidir si el problema es la API o la base. Si dice `42703` y `component_name`, falta la migración.
2. Si hay que regresar, **primero se regresa la API** a la versión anterior.
3. La columna se queda. No estorba, porque la API anterior no la usa.

Quitar primero la columna causaría el mismo error del paso 3, porque la API nueva la seguiría pidiendo.

Para comprobarlo, conté cuántas veces aparece la columna en la consulta de cada versión: **0 en la anterior y 4 en la nueva**.

```powershell
$f = "apps\api\src\modules\maintenance\scheduling\scheduling.store.ts"
(Select-String component_name "$practica\$f").Count
(Select-String component_name $f).Count
```

## Qué aprendí

- **Problema encontrado:** en el primer intento, las migraciones se detuvieron con `failed to read signing keys: NotFound`. El archivo de claves no está en Git a propósito. Lo resolví desactivando esa línea en la copia, sin copiar las claves.
- Conviene probar estos cambios en un entorno aislado. Ahí se puede provocar el error sin afectar a nadie y ver si la causa está en la API o en la base.

## Qué no se probó

- La consulta se ejecutó directo en el código de la API, sin pasar por el inicio de sesión ni por la web.
- La base estaba vacía. No se probó con actividades reales ni ficticias.
- La reversa se comprobó leyendo el código. No se ejecutó la API anterior.

## Anexo: script de consulta

Se guarda como `tmp/practica-142.ts`.

```ts
// Práctica local del #142: ejecuta la consulta real de Mantenimiento de la API contra la base local.
// Sólo lee. Se niega a conectarse a algo que no sea esta computadora.
import type { AuthorizationSubject } from "@ice24/authorization";
import type { SecurityRequest } from "../apps/api/src/common/security/security-request.js";

const url = new URL(process.env.DATABASE_URL ?? "");
if (!["127.0.0.1", "localhost"].includes(url.hostname) || url.port !== "54322")
  throw new Error("Sólo se permite la base local en 127.0.0.1:54322");

const { MaintenanceStore } =
  await import("../apps/api/src/modules/maintenance/scheduling/scheduling.store.js");
const account = "00000000-0000-4000-8000-000000000142"; // cuenta ficticia
const subject: AuthorizationSubject = {
  userId: account,
  membershipId: account,
  membershipAccountId: account,
  membershipStatus: "ACTIVE",
  contextActive: true,
  accountAccessMode: "ACTIVE",
  assuranceLevel: "aal2",
  permissions: [
    {
      code: "maintenance.read",
      effect: "ALLOW",
      classification: "CONFIDENTIAL",
    },
  ],
  accountWide: true,
  branchIds: new Set(),
  machineIds: new Set(),
};

const store = new MaintenanceStore();
try {
  const page = await store.list({ authorizationSubject: subject } as unknown as SecurityRequest, {
    limit: 25,
  });
  console.log(`OK: la API respondió. Actividades: ${page.items.length}`);
} catch (error) {
  const { code, message } = error as { code?: string; message: string };
  console.log(`FALLA: ${code ?? "sin código"} · ${message}`);
  process.exitCode = 1;
} finally {
  await store.onModuleDestroy();
}
```
