/**
 * Production seed script — intentionally creates NO dummy users, attendance,
 * leaves, payroll runs, reviews, or mock emails.
 *
 * Visit /setup in the browser on first launch to create your real Super Admin
 * account and company profile safely.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const userCount = await prisma.user.count();
  console.log(`Database connected. Existing users: ${userCount}`);

  if (userCount === 0) {
    console.log(
      "No dummy data inserted. Open http://localhost:3000/setup to create your real Super Admin account."
    );
  } else {
    console.log("System is already initialized.");
  }
}

main()
  .catch((err) => {
    console.error("Database check error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
