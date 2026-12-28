import { Prisma } from "../../generated/prisma/client";
import { prisma } from "../lib/prisma";
import { HANDBOOK_SCHOOLS } from "./handbookData";

/** "Life Sciences School" = "School of Life Science", "&" = "and" */
const nameKey = (name: string) =>
  name
    .toLowerCase()
    .replace(/\(.*?\)|[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !["school", "discipline", "of", "and"].includes(w))
    .map((w) => w.replace(/s$/, ""))
    .sort()
    .join(" ");

/**
 * Fills schools and disciplines from the student handbook, once: it stops as
 * soon as one discipline has an overview, so later edits, renames and deletions
 * by the super admin stay. Existing rows keep their id, name, code and every
 * value they already have. Nobody is appointed here.
 */
export const seedHandbook = async () => {
  const isSeeded = (db: Prisma.TransactionClient) =>
    db.discipline.findFirst({
      where: { overview: { not: Prisma.DbNull } },
      select: { id: true },
    });

  if (await isSeeded(prisma)) return;

  await prisma.$transaction(
    async (tx) => {
      // Two servers can start at the same time
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('seed-handbook'))`;
      if (await isSeeded(tx)) return;

      const schools = await tx.school.findMany();
      const disciplines = await tx.discipline.findMany();
      const disciplineByName = new Map(
        disciplines.map((d) => [nameKey(d.name), d]),
      );
      const claimed = new Set<string>();
      const created: Prisma.DisciplineCreateManyInput[] = [];

      for (const { disciplines: entries, ...school } of HANDBOOK_SCHOOLS) {
        const homes = entries.map(
          ({ name }) => disciplineByName.get(nameKey(name))?.schoolId,
        );
        // By name, else the school that already holds its disciplines
        const existing =
          schools.find((s) => nameKey(s.name) === nameKey(school.name)) ??
          schools.find((s) => homes.includes(s.id) && !claimed.has(s.id)) ??
          schools.find((s) => s.code === school.code && !claimed.has(s.id));

        const { id: schoolId } = existing
          ? await tx.school.update({
              where: { id: existing.id },
              data: { location: existing.location ?? school.location },
            })
          : await tx.school.create({ data: school });
        claimed.add(schoolId);

        for (const { overview, ...entry } of entries) {
          const row = disciplineByName.get(nameKey(entry.name));
          const content = {
            description: row?.description || entry.description,
            overview: overview as unknown as Prisma.InputJsonObject,
          };

          if (row) {
            await tx.discipline.update({
              where: { id: row.id },
              data: content,
            });
          } else if (
            disciplines.some(
              (d) => d.schoolId === schoolId && d.code === entry.code,
            )
          ) {
            console.warn(
              `⚠️ Handbook: ${entry.name} skipped, code ${entry.code} is taken in its school`,
            );
          } else {
            created.push({ ...entry, ...content, schoolId });
          }
        }
      }

      // One query instead of one per discipline: a cold start must stay short
      await tx.discipline.createMany({ data: created });

      console.log("📘 Schools and disciplines filled from the handbook.");
    },
    { timeout: 60_000, maxWait: 15_000 },
  );
};
