import { createHash, createPublicKey, generateKeyPairSync } from "node:crypto";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs/promises";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const outputDir = path.resolve(process.argv[2] || path.join(homedir(), ".ornaos", "license-keys"));
const relative = path.relative(repoRoot, outputDir);
if (relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative))) {
  throw new Error("Choose a key directory outside the OrnaOS workspace.");
}

await fs.mkdir(outputDir, { recursive: true });
const { publicKey, privateKey } = generateKeyPairSync("ed25519", {
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});
const keyId = createHash("sha256")
  .update(createPublicKey(publicKey).export({ type: "spki", format: "der" }))
  .digest("hex")
  .slice(0, 24);

await fs.writeFile(path.join(outputDir, "ornaos-license-private.pem"), privateKey, { flag: "wx", mode: 0o600 });
await fs.writeFile(path.join(outputDir, "ornaos-license-public.pem"), publicKey, { flag: "wx" });
await fs.writeFile(path.join(outputDir, "key-id.txt"), `${keyId}\n`, { flag: "wx" });
console.log(`License keys created in ${outputDir}`);
console.log("Keep ornaos-license-private.pem offline and outside every customer application.");
console.log("Configure ORNAOS_LICENSE_PUBLIC_KEY with the public PEM in customer deployments.");
