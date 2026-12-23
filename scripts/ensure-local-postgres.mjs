import nextEnv from "@next/env";
import { spawn } from "node:child_process";
import { createConnection } from "node:net";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const isDev = process.env.NODE_ENV === "development" || process.env.npm_lifecycle_event === "dev";
nextEnv.loadEnvConfig(root, isDev);

const rawDatabaseUrl = process.env.DATABASE_URL;
if (!rawDatabaseUrl) {
  throw new Error("DATABASE_URL is missing. Configure it in .env before starting OrnaOS.");
}

let databaseUrl;
try {
  databaseUrl = new URL(rawDatabaseUrl);
} catch {
  throw new Error("DATABASE_URL is invalid. Check the PostgreSQL URL in .env.");
}

const host = databaseUrl.hostname.replace(/^\[|\]$/g, "").toLowerCase();
const port = Number(databaseUrl.port || 5432);
const localHosts = new Set(["localhost", "127.0.0.1", "::1"]);

if (!localHosts.has(host)) {
  console.log(`[database] Using configured remote PostgreSQL host ${host}.`);
  process.exit(0);
}

function canConnect() {
  return new Promise((resolve) => {
    const socket = createConnection({ host, port });
    const finish = (available) => {
      socket.destroy();
      resolve(available);
    };
    socket.setTimeout(750);
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
    socket.once("timeout", () => finish(false));
  });
}

async function waitForPostgres(attempts = 20) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (await canConnect()) return true;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

if (await canConnect()) {
  console.log(`[database] PostgreSQL is ready at ${host}:${port}.`);
  process.exit(0);
}

const configuredPgBinDir = process.env.PG_BIN_DIR
  ? path.resolve(root, process.env.PG_BIN_DIR)
  : path.resolve(root, "./runtime/pgsql/bin");
const systemPgRoot = process.env.ProgramFiles
  ? path.join(process.env.ProgramFiles, "PostgreSQL")
  : "";
const systemPgBinDirs = systemPgRoot && fs.existsSync(systemPgRoot)
  ? fs.readdirSync(systemPgRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join(systemPgRoot, entry.name, "bin"))
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
  : [];
const pgBinDir = [configuredPgBinDir, ...systemPgBinDirs].find((dir) =>
  fs.existsSync(path.join(dir, "pg_ctl.exe")),
);
const pgCtl = pgBinDir ? path.join(pgBinDir, "pg_ctl.exe") : "";
const pgData = path.resolve(root, "data", "pgdata");

if (process.platform !== "win32" || !pgCtl || !fs.existsSync(path.join(pgData, "PG_VERSION"))) {
  throw new Error(
    `PostgreSQL is not reachable at ${host}:${port}, and the bundled local server is unavailable. Start PostgreSQL or check DATABASE_URL.`,
  );
}

console.log(`[database] PostgreSQL is down; starting the bundled server for ${host}:${port}...`);
const startProcess = spawn(
  pgCtl,
  ["-D", pgData, "-l", path.resolve(root, "data", "postgres.log"), "-o", `-p ${port}`, "-w", "-t", "30", "start"],
  { detached: true, stdio: "ignore", windowsHide: true },
);
await new Promise((resolve, reject) => {
  startProcess.once("error", reject);
  startProcess.once("exit", (code) => {
    if (code === 0) resolve();
    else reject(new Error(`pg_ctl exited with status ${code ?? "unknown"}. Check data/postgres.log.`));
  });
});

if (!(await waitForPostgres())) {
  throw new Error(
    `The bundled PostgreSQL server did not become ready at ${host}:${port}. Check data/postgres.log for details.`,
  );
}

console.log(`[database] PostgreSQL is ready at ${host}:${port}.`);
