import { gzipSync } from "node:zlib";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type DmmfField = {
  name: string;
  kind: string;
  type: string;
  relationFromFields?: string[];
};

type DmmfModel = { name: string; fields: DmmfField[] };
type DynamicDelegate = { findMany(args: unknown): Promise<Record<string, unknown>[]> };

const EXCLUDED_MODELS = new Set(["BackupRecord", "BackupAccessRequest", "LicenseRecord", "LoginThrottle"]);
const PRIVATE_USER_FIELDS = new Set(["passwordHash", "passwordOtpHash", "passwordOtpExpiresAt", "tokenVersion"]);

function delegateFor(client: unknown, modelName: string): DynamicDelegate {
  const key = `${modelName.slice(0, 1).toLowerCase()}${modelName.slice(1)}`;
  const delegate = (client as Record<string, unknown>)[key];
  if (!delegate || typeof delegate !== "object" || !("findMany" in delegate)) {
    throw new Error(`Backup export does not support model ${modelName}.`);
  }
  return delegate as DynamicDelegate;
}

function asJsonSafe(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) =>
    typeof item === "bigint" ? item.toString() : item,
  );
}

/** Builds a company-scoped, compressed JSON archive without querying any other tenant's rows. */
export async function buildTenantBackup(companyId: string): Promise<{ fileName: string; fileData: Buffer }> {
  const modelDefinitions = (Prisma.dmmf.datamodel.models as unknown as DmmfModel[])
    .filter((model) => !EXCLUDED_MODELS.has(model.name));

  const tables = await prisma.$transaction(async (tx) => {
    const txClient = tx as unknown as Record<string, unknown>;
    const data = new Map<string, Record<string, unknown>[]>();
    const tenantIds = new Map<string, Set<unknown>>();

    const company = await tx.company.findUnique({ where: { id: companyId } });
    if (!company) throw new Error("Company was not found while preparing the backup.");
    data.set("Company", [company as unknown as Record<string, unknown>]);
    tenantIds.set("Company", new Set([companyId]));

    // Every directly scoped query is constrained by the active company id.
    for (const model of modelDefinitions) {
      if (model.name === "Company" || !model.fields.some((field) => field.name === "companyId" && field.kind === "scalar")) continue;
      const rows = await delegateFor(txClient, model.name).findMany({ where: { companyId } });
      data.set(model.name, rows);
      tenantIds.set(model.name, new Set(rows.map((row) => row.id).filter((id) => id !== undefined)));
    }

    // Include child tables without companyId (items, images, stage logs, installments),
    // but only when every tenant-owned foreign key points to a row already in this archive.
    for (const model of modelDefinitions) {
      if (data.has(model.name)) continue;
      const relations = model.fields
        .filter((field) => field.kind === "object" && (field.relationFromFields?.length ?? 0) === 1)
        .map((field) => ({ target: field.type, foreignKey: field.relationFromFields![0] }))
        .filter((relation) => tenantIds.has(relation.target));
      if (relations.length === 0) continue;

      const queryRelations = relations.filter((relation) => (tenantIds.get(relation.target)?.size ?? 0) > 0);
      if (queryRelations.length === 0) continue;
      const candidates = await delegateFor(txClient, model.name).findMany({
        where: {
          OR: queryRelations.map((relation) => ({
            [relation.foreignKey]: { in: [...(tenantIds.get(relation.target) ?? [])] },
          })),
        },
      });
      const rows = candidates.filter((row) => relations.every((relation) => {
        const foreignId = row[relation.foreignKey];
        return foreignId == null || (tenantIds.get(relation.target)?.has(foreignId) ?? true);
      }));
      data.set(model.name, rows);
      tenantIds.set(model.name, new Set(rows.map((row) => row.id).filter((id) => id !== undefined)));
    }

    const archiveTables: Record<string, Record<string, unknown>[]> = {};
    for (const [modelName, rows] of data) {
      archiveTables[modelName] = modelName === "User"
        ? rows.map((row) => Object.fromEntries(Object.entries(row).filter(([key]) => !PRIVATE_USER_FIELDS.has(key))))
        : rows;
    }
    return { company: { id: companyId, name: company.name }, tables: archiveTables };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 120_000 });

  const now = new Date();
  const timestamp = now.toISOString().replace(/[:.]/g, "-");
  const json = asJsonSafe({ format: "OrnaOS-Tenant-Backup", version: 1, exportedAt: now.toISOString(), ...tables });
  return {
    fileName: `ornaos-company-backup-${companyId}-${timestamp}.json.gz`,
    fileData: gzipSync(Buffer.from(json, "utf8"), { level: 9 }),
  };
}
