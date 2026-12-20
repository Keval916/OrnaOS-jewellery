import { createPrivateKey, createPublicKey, sign } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { canonicalLicensePayload, getLicenseKeyId, licensePayloadSchema } from "../../src/lib/license";

function arg(name: string): string {
  const index = process.argv.indexOf(name);
  if (index < 0 || !process.argv[index + 1]) throw new Error(`Missing ${name}`);
  return process.argv[index + 1];
}

async function main() {
  const root = process.cwd();
  const payloadPath = path.resolve(arg("--payload"));
  const privateKeyPath = path.resolve(arg("--private-key"));
  const outputPath = path.resolve(arg("--output"));
  const privateRelative = path.relative(root, privateKeyPath);
  if (privateRelative === "" || (!privateRelative.startsWith(`..${path.sep}`) && privateRelative !== ".." && !path.isAbsolute(privateRelative))) {
    throw new Error("The signing private key must be stored outside the customer application workspace.");
  }

  const rawPayload = JSON.parse(await readFile(payloadPath, "utf8")) as unknown;
  const payload = licensePayloadSchema.parse(rawPayload);
  const privateKey = createPrivateKey(await readFile(privateKeyPath, "utf8"));
  const publicKey = createPublicKey(privateKey);
  const signature = sign(null, Buffer.from(canonicalLicensePayload(payload)), privateKey).toString("base64");
  const envelope = { keyId: getLicenseKeyId(publicKey), payload, signature };
  await writeFile(outputPath, `${JSON.stringify(envelope, null, 2)}\n`, { flag: "wx" });
  console.log(`Signed license written to ${outputPath}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "License signing failed");
  process.exitCode = 1;
});
