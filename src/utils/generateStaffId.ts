import { prisma } from "../lib/prisma";

export async function generateOfficialsId(
  joiningDate: Date | string,
): Promise<string> {
  const date = new Date(joiningDate);

  if (Number.isNaN(date.getTime())) {
    throw new Error("Invalid joining date");
  }

  const year = date.getFullYear();
  const yearPrefix = String(year).slice(-2);

  const startDate = new Date(year, 0, 1);
  const endDate = new Date(year + 1, 0, 1);

  // Count teachers and staff who joined in the same year.
  const [teacherCount, staffCount] = await Promise.all([
    prisma.teacher.count({
      where: {
        joiningDate: {
          gte: startDate,
          lt: endDate,
        },
      },
    }),

    prisma.staffProfile.count({
      where: {
        joiningDate: {
          gte: startDate,
          lt: endDate,
        },
      },
    }),
  ]);

  const nextSerial = teacherCount + staffCount + 1;

  if (nextSerial > 9999) {
    throw new Error("Official ID serial limit reached for this year");
  }

  const serialNumber = String(nextSerial).padStart(4, "0");

  return `${yearPrefix}${serialNumber}`;
}
