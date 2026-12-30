import {
  AcademicTerm,
  Prisma,
  TermRegistrationStatus,
  TermStatus,
} from "../../generated/prisma/client";
import AppError from "../errors/AppError";
import { toDateString, todayString } from "./examSchedule.utils";

type Tx = Prisma.TransactionClient;

/** Registrations that count as "taking the course" for results and review */
export const ACTIVE_REGISTRATION_STATUSES: TermRegistrationStatus[] = [
  TermRegistrationStatus.PENDING,
  TermRegistrationStatus.APPROVED,
];

/** Rows of StudentTermRegistrationCourse that put a student on the course list */
export const ON_COURSE_LIST = {
  registration: { status: { in: ACTIVE_REGISTRATION_STATUSES } },
} satisfies Prisma.StudentTermRegistrationCourseWhereInput;

/** Statuses in which a term can be the current one */
export const ACTIVE_TERM_STATUSES: TermStatus[] = [
  TermStatus.REGISTRATION_OPEN,
  TermStatus.IN_PROGRESS,
];

/** COMPLETED is reached only through completeTerm, which also cleans up */
export const TERM_TRANSITIONS: Record<TermStatus, TermStatus[]> = {
  PLANNED: ["REGISTRATION_OPEN", "CANCELLED"],
  REGISTRATION_OPEN: ["IN_PROGRESS", "CANCELLED"],
  // back to REGISTRATION_OPEN = late registration
  IN_PROGRESS: ["REGISTRATION_OPEN", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

const TERM_ACTIONS = {
  REGISTER: {
    label: "Term registration",
    allowed: ["REGISTRATION_OPEN"],
  },
  // Students can only register for courses that already exist, so offering has to
  // be possible before the term is in progress
  OFFER_COURSE: {
    label: "Offering courses",
    allowed: ["PLANNED", "REGISTRATION_OPEN", "IN_PROGRESS"],
  },
  APPROVE_REGISTRATION: {
    label: "Updating registrations",
    allowed: ["REGISTRATION_OPEN", "IN_PROGRESS"],
  },
  SCHEDULE_CLASS: {
    label: "Changing class schedules",
    allowed: ["REGISTRATION_OPEN", "IN_PROGRESS"],
  },
  SCHEDULE_EXAM: {
    label: "Changing the exam routine",
    allowed: ["IN_PROGRESS"],
  },
  // COMPLETED: terms that were completed before results had a review step
  RESULTS: {
    label: "Processing results",
    allowed: ["IN_PROGRESS", "COMPLETED"],
  },
} satisfies Record<string, { label: string; allowed: TermStatus[] }>;

export type TermAction = keyof typeof TERM_ACTIONS;

const readable = (status: string) => status.toLowerCase().replaceAll("_", " ");

export const assertTermAllows = (
  term: Pick<AcademicTerm, "name" | "status" | "isCurrent">,
  action: TermAction,
) => {
  const { label, allowed } = TERM_ACTIONS[action];

  if (!(allowed as TermStatus[]).includes(term.status)) {
    throw AppError.conflict(
      `${label} is not possible while ${term.name} is ${readable(term.status)}. It must be ${allowed
        .map(readable)
        .join(" or ")}`,
    );
  }

  if (ACTIVE_TERM_STATUSES.includes(term.status) && !term.isCurrent) {
    throw AppError.conflict(
      `${term.name} is not the current academic term. Make it current in Term Management first`,
    );
  }
};

/** Both dates are inclusive, in university local time */
export const assertRegistrationWindow = (
  term: Pick<AcademicTerm, "name" | "registrationStart" | "registrationEnd">,
) => {
  if (!term.registrationStart || !term.registrationEnd) {
    throw AppError.badRequest("Registration dates are not set for this term");
  }

  const today = todayString();
  const start = toDateString(term.registrationStart);
  const end = toDateString(term.registrationEnd);

  if (today < start) {
    throw AppError.badRequest(
      `Registration for ${term.name} starts on ${start}`,
    );
  }
  if (today > end) {
    throw AppError.badRequest(`Registration for ${term.name} ended on ${end}`);
  }
};

/** Runs a locking query; a write conflict becomes a clear "try again" */
const runLock = async (query: Promise<unknown>) => {
  try {
    await query;
  } catch (error) {
    if (/40001|40P01|could not serialize|deadlock/i.test(String(error))) {
      throw AppError.conflict(
        "This record was just changed by someone else. Please try again",
      );
    }
    throw error;
  }
};

/**
 * Locks the term row for the rest of the transaction and returns it.
 * SHARE: work that depends on the status (many at once are fine).
 * UPDATE: changing the status, submitting or publishing (waits for all others).
 */
export const lockTerm = async (
  tx: Tx,
  termId: string,
  mode: "SHARE" | "UPDATE",
) => {
  await runLock(
    mode === "UPDATE"
      ? tx.$queryRaw`SELECT "id" FROM "academic_terms" WHERE "id" = ${termId} FOR UPDATE`
      : tx.$queryRaw`SELECT "id" FROM "academic_terms" WHERE "id" = ${termId} FOR SHARE`,
  );

  const term = await tx.academicTerm.findUnique({ where: { id: termId } });
  if (!term) throw AppError.notFound("Academic term not found");
  return term;
};

/** Locks the term of an offered course and checks that `action` is allowed */
export const lockOfferedCourseTerm = async (
  tx: Tx,
  offeredCourseId: string,
  action: TermAction,
) => {
  const offered = await tx.offeredCourse.findUnique({
    where: { id: offeredCourseId },
    select: { termId: true },
  });
  if (!offered) throw AppError.notFound("Offered course not found");

  const term = await lockTerm(tx, offered.termId, "SHARE");
  assertTermAllows(term, action);
  return term;
};

/**
 * Keeps the student list of courses still for the rest of the transaction.
 * SHARE: changing registrations (many students at once are fine).
 * UPDATE: work that copies the whole list, i.e. taking attendance and creating
 * the chat group. Without it, a student who registers at the same moment would
 * be in neither. Always locked in id order, so two bulk changes cannot deadlock.
 */
export const lockCourseLists = async (
  tx: Tx,
  offeredCourseIds: string[],
  mode: "SHARE" | "UPDATE",
) => {
  if (!offeredCourseIds.length) return;
  await runLock(
    mode === "UPDATE"
      ? tx.$queryRaw`SELECT "id" FROM "offered_courses" WHERE "id" = ANY(${offeredCourseIds}) ORDER BY "id" FOR NO KEY UPDATE`
      : tx.$queryRaw`SELECT "id" FROM "offered_courses" WHERE "id" = ANY(${offeredCourseIds}) ORDER BY "id" FOR SHARE`,
  );
};

/**
 * Serializes everything that writes one student's term results (marks, finalize,
 * review). Always locked in id order, so two bulk writes cannot deadlock.
 */
export const lockEnrollments = async (tx: Tx, enrollmentIds: string[]) => {
  if (!enrollmentIds.length) return;
  await runLock(
    tx.$queryRaw`SELECT "id" FROM "student_term_enrollments" WHERE "id" = ANY(${enrollmentIds}) ORDER BY "id" FOR UPDATE`,
  );
};

export const lockCourseResult = async (tx: Tx, resultId: string) =>
  runLock(
    tx.$queryRaw`SELECT "id" FROM "student_course_results" WHERE "id" = ${resultId} FOR UPDATE`,
  );

/** Only one transaction at a time can decide which term is current */
export const lockCurrentTerm = async (tx: Tx) =>
  runLock(tx.$executeRaw`SELECT pg_advisory_xact_lock(726001)`);

/**
 * Offers that make a course "Offered" now: those of the current, active term.
 * Always looked up, never stored, so the filter and the badge cannot disagree.
 */
export const OFFERED_NOW = {
  term: { isCurrent: true, status: { in: ACTIVE_TERM_STATUSES } },
} satisfies Prisma.OfferedCourseWhereInput;

/**
 * courses.isOffered is an old column that nothing reads or sets any more.
 * Clears what earlier versions left in it when a term ends.
 */
export const clearOldOfferedFlags = (tx: Tx) =>
  tx.course.updateMany({
    where: { isOffered: true },
    data: { isOffered: false },
  });
