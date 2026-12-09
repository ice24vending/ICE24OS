import { componentMetadataSchema, catalogEntrySchema } from "@ice24/contracts";
import { BadRequestException } from "@nestjs/common";
import type { PoolClient } from "pg";

/** Only optional, version-compatible fields; never infer metadata from the component's name. */
export function catalogMetadata(data: Record<string, unknown>) {
  const input = Object.fromEntries(
    Object.keys(componentMetadataSchema.shape)
      .filter((key) => data[key] !== undefined)
      .map((key) => [key, data[key]]),
  );
  const metadata = componentMetadataSchema.parse(input);
  return {
    ...metadata,
    iconKey: metadata.iconKey ?? "generic",
    isSparePart: metadata.isSparePart ?? false,
    compatibleModelIds: metadata.compatibleModelIds ?? [],
  };
}

export async function validateCatalogModels(client: PoolClient, ids: readonly string[] = []) {
  if (!ids.length) return;
  const result = await client.query(
    "select id from equipment.technical_models where id=any($1::uuid[]) and status='active' for share",
    [ids],
  );
  if (result.rowCount !== ids.length)
    throw new BadRequestException("Compatible models must exist and be active");
}

export function catalogProjection(row: Record<string, unknown>) {
  const data =
    typeof row.data === "object" && row.data !== null && !Array.isArray(row.data)
      ? (row.data as Record<string, unknown>)
      : {};
  return catalogEntrySchema.parse({
    id: row.id,
    kind: row.kind,
    code: row.code,
    scope: row.scope,
    status: row.status,
    row_version: row.row_version,
    data: { name: row.code, ...data, ...catalogMetadata(data) },
  });
}
