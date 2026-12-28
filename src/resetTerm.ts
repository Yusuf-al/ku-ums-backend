import { Prisma } from "../generated/prisma/client";
import config from "./config";
import { prisma } from "./lib/prisma";
import { seedTerm } from "./utils/seedTerm";

/**
 * Keeps the core tables, empties every other one and creates a new term.
 *   npx tsx src/resetTerm.ts                          only shows what would go
 *   npx tsx src/resetTerm.ts --confirm=<host>/<name>  does it
 * All in one transaction: if anything fails, nothing has changed.
 */
const KEEP = [
  "users",
  "schools",
  "disciplines",
  "academic_buildings",
  "classrooms",
  "courses",
  "students",
  "teachers",
  "staff_profiles",
];

const countRows = async (db: Prisma.TransactionClient, tables: string[]) => {
  const counts = await db.$queryRawUnsafe<{ name: string; rows: number }[]>(
    tables
      .map((t) => `SELECT '${t}' AS name, count(*)::int AS rows FROM "${t}"`)
      .join(" UNION ALL "),
  );
  return Object.fromEntries(counts.map((c) => [c.name, c.rows]));
};

const main = async () => {
  const { host, pathname } = new URL(`${config.db_url}`);
  const target = `${host}${pathname}`;
  const confirmed = process.argv.includes(`--confirm=${target}`);

  const tables = (
    await prisma.$queryRaw<{ name: string }[]>`
      SELECT tablename AS name FROM pg_tables
      WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
      ORDER BY tablename`
  ).map((row) => row.name);

  const missing = KEEP.filter((table) => !tables.includes(table));
  if (missing.length) {
    throw new Error(`Table(s) not found: ${missing.join(", ")}`);
  }
  const clear = tables.filter((table) => !KEEP.includes(table));

  const before = await countRows(prisma, tables);
  console.log(`Database: ${target}`);
  console.table(
    tables
      .filter((table) => before[table])
      .map((table) => ({
        table,
        rows: before[table],
        action: KEEP.includes(table) ? "keep" : "DELETE",
      })),
  );

  if (!confirmed) {
    console.log(
      `Nothing was changed. Deleted rows cannot be restored, so make a backup first.\nTo clear the tables marked DELETE and create the new term:\n\n  npx tsx src/resetTerm.ts --confirm=${target}\n`,
    );
    return;
  }

  await prisma.$transaction(
    async (tx) => {
      // No CASCADE: Postgres refuses if a table that is kept depends on these
      await tx.$executeRawUnsafe(
        `TRUNCATE TABLE ${clear.map((t) => `"${t}"`).join(", ")}`,
      );
      // Nothing is offered any more, so every course can be offered again
      await tx.course.updateMany({
        where: { isOffered: true },
        data: { isOffered: false },
      });
      await seedTerm(tx);
    },
    { maxWait: 15_000, timeout: 120_000 },
  );

  console.log("Done. The tables marked keep still have all their rows.");
};

main()
  .catch((error) => {
    console.error("Failed, nothing was changed:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
