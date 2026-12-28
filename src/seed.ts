import { prisma } from "./lib/prisma";
import { seedAll } from "./utils/seedAll";

// npm run seed: fills the database that DATABASE_URL in .env points to
seedAll()
  .then(() => console.log("Seed finished."))
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
