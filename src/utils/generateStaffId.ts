import { Prisma } from "../../generated/prisma/client";
import AppError from "../errors/AppError";
import { lockUids, nextFreeUid } from "./generateUid";

/** Call it in the transaction that creates the teacher or staff, so the ID stays free */
export async function generateOfficialsId(
  tx: Prisma.TransactionClient,
  joiningDate: Date | string,
): Promise<string> {
  const date = new Date(joiningDate);

  if (Number.isNaN(date.getTime())) {
    throw AppError.badRequest("Invalid joining date");
  }

  const year = date.getFullYear();
  const joinedThatYear = {
    joiningDate: {
      gte: new Date(year, 0, 1),
      lt: new Date(year + 1, 0, 1),
    },
  };

  // Count behind the lock: nobody else can take the same serial
  await lockUids(tx);

  // Teachers and staff share one serial per joining year
  const teacherCount = await tx.teacher.count({ where: joinedThatYear });
  const staffCount = await tx.staffProfile.count({ where: joinedThatYear });

  return nextFreeUid(
    tx,
    String(year).slice(-2),
    teacherCount + staffCount + 1,
    4,
  );
}
