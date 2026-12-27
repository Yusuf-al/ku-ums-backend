import { Prisma } from "../../generated/prisma/client";
import AppError from "../errors/AppError";
import { lockUids, nextFreeUid } from "./generateUid";

/** Call it in the transaction that creates the student, so the ID stays free */
export async function generateStudentId(
  tx: Prisma.TransactionClient,
  disciplineId: string,
  admissionSession: string,
): Promise<string> {
  // 1. Validate the admission session (e.g. "2026-2027")
  const session = admissionSession.trim();
  const sessionMatch = session.match(/^(\d{4})-(\d{4})$/);

  if (!sessionMatch) {
    throw AppError.badRequest(
      "Invalid admission session. Expected format: YYYY-YYYY",
    );
  }

  const startYear = Number(sessionMatch[1]);
  const endYear = Number(sessionMatch[2]);

  if (endYear !== startYear + 1) {
    throw AppError.badRequest(
      "Admission session must contain consecutive years",
    );
  }

  // 2. Find the discipline and its code
  const discipline = await tx.discipline.findUnique({
    where: { id: disciplineId },
    select: { code: true },
  });

  if (!discipline) {
    throw AppError.notFound("Discipline not found");
  }

  // 3. Count behind the lock: nobody else can take the same serial
  await lockUids(tx);
  const studentCount = await tx.student.count({
    where: { disciplineId, admissionSession: session },
  });

  // 4. <last two digits of the ending year><discipline code><serial>
  const year = String(endYear).slice(-2);
  const disciplineCode = discipline.code.padStart(2, "0");

  return nextFreeUid(tx, `${year}${disciplineCode}`, studentCount + 1, 2);
}
