import { prisma } from "../lib/prisma";

export async function generateStudentId(
  disciplineId: string,
  admissionSession: string,
): Promise<string> {
  // 1. Validate the admission session (e.g. "2026-2027")
  const sessionMatch = admissionSession.trim().match(/^(\d{4})-(\d{4})$/);

  if (!sessionMatch) {
    throw new Error("Invalid admission session. Expected format: YYYY-YYYY");
  }

  const startYear = Number(sessionMatch[1]);
  const endYear = Number(sessionMatch[2]);

  if (endYear !== startYear + 1) {
    throw new Error("Admission session must contain consecutive years");
  }

  // 2. Take the last two digits of the ending year
  const year = String(endYear).slice(-2);

  // 3. Find the discipline and its code
  const discipline = await prisma.discipline.findUnique({
    where: {
      id: disciplineId,
    },
    select: {
      code: true,
    },
  });

  if (!discipline) {
    throw new Error("Discipline not found");
  }

  // Ensure the discipline code has at least 2 digits
  const disciplineCode = discipline.code.padStart(2, "0");

  // 4. Count students in this discipline AND admission session
  const studentCount = await prisma.student.count({
    where: {
      disciplineId,
      admissionSession: admissionSession.trim(),
    },
  });

  // 5. Generate a 2-digit serial number
  const nextSerial = studentCount + 1;

  if (nextSerial > 99) {
    throw new Error(
      "Student serial limit reached for this discipline and session",
    );
  }

  const serialNumber = String(nextSerial).padStart(2, "0");

  // 6. Return the generated student ID
  return `${year}${disciplineCode}${serialNumber}`;
}
