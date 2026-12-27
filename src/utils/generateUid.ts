import { Prisma } from "../../generated/prisma/client";

/** Only one transaction at a time can pick an ID. Released when it ends. */
export const lockUids = (tx: Prisma.TransactionClient) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(726002)`;

/**
 * The first unused ID from `serial` on. Skips IDs that are taken, for example
 * when an earlier record was removed and the count is behind the last serial.
 */
export const nextFreeUid = async (
  tx: Prisma.TransactionClient,
  prefix: string,
  serial: number,
  minDigits: number,
) => {
  const users = await tx.user.findMany({
    where: { uid: { startsWith: prefix } },
    select: { uid: true },
  });
  const taken = new Set(users.map((user) => user.uid));

  let next = serial;
  let uid: string;
  do {
    // More digits once they are needed: ...99 is followed by ...100
    uid = `${prefix}${String(next++).padStart(minDigits, "0")}`;
  } while (taken.has(uid));

  return uid;
};
