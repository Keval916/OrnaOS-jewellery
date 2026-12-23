import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function getRuntimeDatabaseUrl(): string | undefined {
  // Prisma Postgres on Vercel exposes the direct URL for migrations and a
  // pooled URL for application traffic. Prefer the pooled endpoint in every
  // runtime; local environments without it continue to use DATABASE_URL.
  const pooledUrl = process.env.DATABASE_URL_POOLED;
  const databaseUrl = pooledUrl ?? process.env.DATABASE_URL;
  if (!databaseUrl || !pooledUrl) return databaseUrl;

  // A small per-function pool is important on Vercel, where each serverless
  // instance owns a separate Prisma pool. Prisma Postgres multiplexes these
  // clients behind its pooler.
  const url = new URL(databaseUrl);
  if (!url.searchParams.has("connection_limit")) {
    url.searchParams.set("connection_limit", process.env.PRISMA_CONNECTION_LIMIT ?? "1");
  }
  return url.toString();
}

const runtimeDatabaseUrl = getRuntimeDatabaseUrl();
const prismaOptions = {
  log: process.env.NODE_ENV === "development"
    ? (["error", "warn"] as ("error" | "warn")[])
    : (["error"] as ("error" | "warn")[]),
  ...(runtimeDatabaseUrl ? { datasources: { db: { url: runtimeDatabaseUrl } } } : {}),
};

export const prisma = globalForPrisma.prisma ?? new PrismaClient(prismaOptions);

// Keep a single client for each warm Vercel function instance as well as in
// local development. This prevents duplicated pools if route bundles reload.
globalForPrisma.prisma = prisma;
