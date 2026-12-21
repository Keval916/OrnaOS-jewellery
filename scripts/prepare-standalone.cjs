/**
 * Copies the files the standalone Next.js server needs beside it: static assets, public files,
 * and the generated Prisma client with its query engine. Run after `next build`.
 */
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const distDir = path.join(root, ".next-prod");
const standalone = path.join(distDir, "standalone");

function copy(src, dest) {
  if (!fs.existsSync(src)) throw new Error(`Missing ${src}. Run the build first.`);
  fs.cpSync(src, dest, { recursive: true, force: true });
}

if (!fs.existsSync(path.join(standalone, "server.js"))) {
  throw new Error("No standalone server found. Check that next.config.ts sets output: \"standalone\" for production builds.");
}

copy(path.join(distDir, "static"), path.join(standalone, ".next-prod", "static"));
if (fs.existsSync(path.join(root, "public"))) copy(path.join(root, "public"), path.join(standalone, "public"));

// Prisma client and engine for the platform this build runs on.
const prismaSrc = path.join(root, "node_modules", ".prisma");
if (fs.existsSync(prismaSrc)) copy(prismaSrc, path.join(standalone, "node_modules", ".prisma"));
const prismaClientSrc = path.join(root, "node_modules", "@prisma", "client");
if (fs.existsSync(prismaClientSrc) && !fs.existsSync(path.join(standalone, "node_modules", "@prisma", "client"))) {
  copy(prismaClientSrc, path.join(standalone, "node_modules", "@prisma", "client"));
}

const engines = [];
(function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full);
    else if (/query_engine|libquery_engine/.test(name)) engines.push(name);
  }
})(path.join(standalone, "node_modules"));
// Database schema as plain SQL, so the installed app needs no Prisma CLI to create tables.
const setupDir = path.join(distDir, "setup");
fs.mkdirSync(setupDir, { recursive: true });
const isWin = process.platform === "win32";
const sql = execFileSync(isWin ? "npx.cmd" : "npx", ["prisma", "migrate", "diff", "--from-empty", "--to-schema-datamodel", "prisma/schema.prisma", "--script"], {
  cwd: root,
  encoding: "utf8",
  shell: isWin,
  maxBuffer: 64 * 1024 * 1024,
});
if (!/CREATE TABLE/.test(sql)) throw new Error("Generated schema SQL looks empty. Check prisma/schema.prisma.");
fs.writeFileSync(path.join(setupDir, "schema.sql"), sql);
copy(path.join(root, "scripts", "setup-windows-install.ps1"), path.join(setupDir, "setup-windows-install.ps1"));
console.log(`Schema SQL: ${sql.length} characters`);

console.log(`Standalone server ready at ${standalone}`);
console.log(`Prisma engines found: ${engines.length ? engines.join(", ") : "NONE"}`);
if (!engines.length) throw new Error("No Prisma query engine was bundled. The desktop app cannot run without it.");
