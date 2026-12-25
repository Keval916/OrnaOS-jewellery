import { PrismaClient } from "@prisma/client";

const email = (process.argv[2] || "kevalsoni254@gmail.com").trim().toLowerCase();
const prisma = new PrismaClient();

async function main() {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    console.log(`User "${email}" not found in this database. Run after creating the account.`);
    return;
  }
  await prisma.user.update({
    where: { email },
    data: { role: "SUPERADMIN", canApproveSensitive: true },
  });
  console.log(`✅ Promoted "${email}" to exclusive Platform SUPERADMIN.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
