import {
  DisciplineResultStatus,
  Prisma,
  ResultReviewStatus,
  UserRole,
} from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { computeTotals, round2, toNum } from "../../utils/grading";
import {
  buildPaginationMeta,
  calculatePagination,
} from "../../utils/paginationHelper";
import {
  assertTermAllows,
  lockEnrollments,
  lockTerm,
} from "../../utils/termLifecycle";
import {
  announceNotifications,
  notifyResultsSubmitted,
} from "../notification/notification.events";
import {
  countByStatus,
  filterByStatus,
  filterStudents,
  getFilterOptions,
  getReviewToken,
} from "./resultReview.filter";
import {
  IDisciplineProgress,
  IReviewCourse,
  IReviewer,
  IReviewQuery,
  IReviewStudent,
  IReviewTeacher,
} from "./resultReview.interface";
import {
  getReviewBlockers,
  ReviewEnrollment,
  reviewableEnrollments,
  reviewSelect,
} from "./resultReview.rules";

type Tx = Prisma.TransactionClient;

const TX_OPTIONS = { maxWait: 10_000, timeout: 30_000 };

const nullable = (value: Prisma.Decimal | null) =>
  value === null ? null : toNum(value);

const getUserNames = async (tx: Tx, ids: (string | null)[]) => {
  const users = await tx.user.findMany({
    where: { id: { in: ids.filter((id) => id !== null) } },
    select: { id: true, name: true },
  });
  return new Map(users.map((user) => [user.id, user.name]));
};

const staffDiscipline = (reviewer: IReviewer) => {
  if (!reviewer.disciplineId) {
    throw AppError.forbidden(
      "Your staff account is not assigned to any discipline",
    );
  }
  return reviewer.disciplineId;
};

// ---------- Reads ----------

const toReviewTeachers = (
  offeredCourse: ReviewEnrollment["courseResults"][number]["offeredCourse"],
): IReviewTeacher[] =>
  (offeredCourse?.instructors ?? []).map(({ teacher, isLeadInstructor }) => ({
    id: teacher.id,
    ...teacher.user,
    isLeadInstructor,
  }));

const toReviewStudent = (
  enrollment: ReviewEnrollment,
  names: Map<string, string>,
): IReviewStudent => {
  const registration = enrollment.student.termRegistrations[0];

  const courses: IReviewCourse[] = enrollment.courseResults.map((r) => {
    const attendance = nullable(
      r.attendanceMarksOverride ?? r.autoAttendanceMarks,
    );
    const finalExam = nullable(r.finalExamMarks);
    const total = nullable(r.totalMarks);

    return {
      resultId: r.id,
      courseCode: r.courseCode ?? r.offeredCourse?.course.courseCode ?? "",
      title: r.courseTitle ?? r.offeredCourse?.course.title ?? "",
      credits: toNum(r.courseCredit ?? r.offeredCourse?.course.credit),
      finalExamMarks: finalExam,
      attendanceMarks: attendance,
      assessmentMarks:
        total === null
          ? null
          : round2(total - (finalExam ?? 0) - (attendance ?? 0)),
      totalMarks: total,
      letterGrade: r.letterGrade,
      gradePoint: nullable(r.gradePoint),
      isFinalized: r.isFinalized,
      returnRemarks: r.returnRemarks,
      teachers: toReviewTeachers(r.offeredCourse),
    };
  });

  // Registered courses without any result yet
  const known = new Set(enrollment.courseResults.map((r) => r.offeredCourseId));
  for (const { offeredCourseId, offeredCourse } of registration?.courses ??
    []) {
    if (known.has(offeredCourseId)) continue;
    courses.push({
      resultId: null,
      courseCode: offeredCourse.course.courseCode,
      title: offeredCourse.course.title,
      credits: toNum(offeredCourse.course.credit),
      finalExamMarks: null,
      attendanceMarks: null,
      assessmentMarks: null,
      totalMarks: null,
      letterGrade: null,
      gradePoint: null,
      isFinalized: false,
      returnRemarks: null,
      teachers: toReviewTeachers(offeredCourse),
    });
  }
  courses.sort((a, b) => a.courseCode.localeCompare(b.courseCode));

  const blockers = getReviewBlockers(enrollment);

  return {
    enrollmentId: enrollment.id,
    studentId: enrollment.student.studentId,
    name: enrollment.student.user.name,
    academicYear: registration?.academicYear ?? null,
    academicTerm: registration?.academicRegTerm ?? null,
    admissionSession: enrollment.student.admissionSession,
    reviewStatus: enrollment.reviewStatus,
    reviewedBy: names.get(enrollment.reviewedById ?? "") ?? null,
    reviewedAt: enrollment.reviewedAt,
    remarks: enrollment.reviewRemarks,
    blockers,
    courses,
    termGpa: courses.every((c) => c.isFinalized)
      ? computeTotals(
          courses.map((c) => ({
            gradePoint: c.gradePoint ?? 0,
            credits: c.credits,
            creditsEarned: 0,
          })),
        ).gpa
      : null,
    matchedCourseCodes: [],
  };
};

/** Progress of every discipline that has students to review in this term */
export const getDisciplineProgress = async (
  tx: Tx,
  termId: string,
): Promise<IDisciplineProgress[]> => {
  const [enrollments, submissions] = [
    await tx.studentTermEnrollment.findMany({
      where: reviewableEnrollments(termId),
      select: {
        reviewStatus: true,
        student: {
          select: {
            discipline: { select: { id: true, name: true, code: true } },
          },
        },
      },
    }),
    await tx.disciplineTermResult.findMany({ where: { termId } }),
  ];

  const names = await getUserNames(
    tx,
    submissions.map((s) => s.submittedById),
  );
  const submissionOf = new Map(submissions.map((s) => [s.disciplineId, s]));
  const progress = new Map<string, IDisciplineProgress>();

  for (const { reviewStatus, student } of enrollments) {
    const { discipline } = student;
    let item = progress.get(discipline.id);

    if (!item) {
      const submission = submissionOf.get(discipline.id);
      item = {
        discipline,
        status: submission?.status ?? "IN_REVIEW",
        total: 0,
        approved: 0,
        returned: 0,
        submittedBy: names.get(submission?.submittedById ?? "") ?? null,
        submittedAt: submission?.submittedAt ?? null,
        remarks: submission?.remarks ?? null,
      };
      progress.set(discipline.id, item);
    }

    item.total++;
    if (reviewStatus === ResultReviewStatus.APPROVED) item.approved++;
    if (reviewStatus === ResultReviewStatus.RETURNED) item.returned++;
  }

  return [...progress.values()].sort((a, b) =>
    a.discipline.name.localeCompare(b.discipline.name),
  );
};

/** The super admin gate: every discipline handed over with everyone approved */
export const isReadyToPublish = (progress: IDisciplineProgress[]) =>
  progress.length > 0 &&
  progress.every(
    (d) =>
      d.status === DisciplineResultStatus.SUBMITTED && d.approved === d.total,
  );

const termSelect = {
  id: true,
  name: true,
  year: true,
  termNo: true,
  academicSession: true,
  status: true,
  isCurrent: true,
  resultsPublishedAt: true,
  completedAt: true,
} satisfies Prisma.AcademicTermSelect;

const findTerm = async (termId: string) => {
  const term = await prisma.academicTerm.findUnique({
    where: { id: termId },
    select: termSelect,
  });
  if (!term) throw AppError.notFound("Academic term not found");
  if (term.completedAt) {
    throw AppError.conflict(
      `${term.name} is completed, so its result review is closed. Published results are on the student profiles`,
    );
  }
  return term;
};

/** SUPER_ADMIN: completion status per discipline */
const getOverview = async (termId: string) => {
  const term = await findTerm(termId);
  const disciplines = await getDisciplineProgress(prisma, termId);

  return {
    term,
    disciplines,
    isUnlocked: isReadyToPublish(disciplines),
    isPublished: !!term.resultsPublishedAt,
  };
};

/**
 * One discipline's results, student by student. Staff always get their own
 * discipline. The super admin picks one, once every discipline is handed over.
 *
 * The filters only narrow down `students`. The summary and `canSubmit` always
 * cover the whole discipline: hidden students must not be submitted unnoticed.
 */
const getDisciplineReview = async (
  reviewer: IReviewer,
  termId: string,
  requestedDisciplineId?: string,
  query: IReviewQuery = {},
) => {
  const term = await findTerm(termId);
  let disciplineId: string;

  if (reviewer.role === UserRole.STAFF) {
    disciplineId = staffDiscipline(reviewer);
  } else {
    if (!requestedDisciplineId) {
      throw AppError.badRequest("Select a discipline");
    }
    disciplineId = requestedDisciplineId;

    if (
      !term.resultsPublishedAt &&
      !isReadyToPublish(await getDisciplineProgress(prisma, termId))
    ) {
      throw AppError.forbidden(
        "Results can be rechecked once every discipline has submitted them",
      );
    }
  }

  const [discipline, submission, enrollments] = await Promise.all([
    prisma.discipline.findUnique({
      where: { id: disciplineId },
      select: { id: true, name: true, code: true },
    }),
    prisma.disciplineTermResult.findUnique({
      where: { termId_disciplineId: { termId, disciplineId } },
    }),
    prisma.studentTermEnrollment.findMany({
      where: reviewableEnrollments(termId, disciplineId),
      select: reviewSelect(termId),
      orderBy: { student: { studentId: "asc" } },
    }),
  ]);
  if (!discipline) throw AppError.notFound("Discipline not found");

  const names = await getUserNames(prisma, [
    submission?.submittedById ?? null,
    ...enrollments.map((e) => e.reviewedById),
  ]);
  const allStudents = enrollments.map((e) => toReviewStudent(e, names));

  const filterOptions = getFilterOptions(allStudents);
  const matching = filterStudents(allStudents, query, filterOptions);
  const students = filterByStatus(matching, query.status);

  const pagination = query.limit
    ? calculatePagination(query)
    : { page: 1, limit: Math.max(students.length, 1) };
  const { limit } = pagination;
  // Approving the last student of the last page must not leave an empty page
  const page = Math.min(
    pagination.page,
    Math.max(Math.ceil(students.length / limit), 1),
  );

  return {
    term,
    discipline,
    status: submission?.status ?? ("IN_REVIEW" as const),
    submittedBy: names.get(submission?.submittedById ?? "") ?? null,
    submittedAt: submission?.submittedAt ?? null,
    remarks: submission?.remarks ?? null,
    canSubmit:
      !term.resultsPublishedAt &&
      submission?.status !== DisciplineResultStatus.SUBMITTED &&
      allStudents.length > 0 &&
      allStudents.every((s) => s.reviewStatus === ResultReviewStatus.APPROVED),
    reviewToken: getReviewToken(allStudents),
    summary: countByStatus(allStudents), // the whole discipline
    statusCounts: countByStatus(matching), // within the filters
    filterOptions,
    students: students.slice((page - 1) * limit, page * limit),
    meta: buildPaginationMeta(students.length, { page, limit }),
  };
};

// ---------- Staff decisions ----------

/**
 * Runs a decision on one student. The term lock keeps it apart from submitting
 * and publishing, the enrollment lock from the teacher and from other staff.
 */
const decideOnStudent = async <T>(
  reviewer: IReviewer,
  termId: string,
  enrollmentId: string,
  decide: (tx: Tx, enrollment: ReviewEnrollment) => Promise<T>,
) => {
  const disciplineId = staffDiscipline(reviewer);

  return prisma.$transaction(async (tx) => {
    const term = await lockTerm(tx, termId, "SHARE");
    assertTermAllows(term, "RESULTS");
    if (term.resultsPublishedAt) {
      throw AppError.conflict("Results of this term are already published");
    }

    await lockEnrollments(tx, [enrollmentId]);
    const enrollment = await tx.studentTermEnrollment.findFirst({
      // Another discipline's student is "not found", not "forbidden"
      where: {
        ...reviewableEnrollments(termId, disciplineId),
        id: enrollmentId,
      },
      select: reviewSelect(termId),
    });
    if (!enrollment) {
      throw AppError.notFound("Student result not found in your discipline");
    }
    if (enrollment.resultPublishedAt) {
      throw AppError.conflict("This result is already published");
    }

    const submission = await tx.disciplineTermResult.findUnique({
      where: { termId_disciplineId: { termId, disciplineId } },
      select: { status: true },
    });
    if (submission?.status === DisciplineResultStatus.SUBMITTED) {
      throw AppError.conflict(
        "Your discipline's results are already submitted. The super admin has to return them first",
      );
    }

    return decide(tx, enrollment);
  }, TX_OPTIONS);
};

const approveStudent = async (
  reviewer: IReviewer,
  termId: string,
  enrollmentId: string,
  remarks?: string,
) =>
  decideOnStudent(reviewer, termId, enrollmentId, async (tx, enrollment) => {
    if (enrollment.reviewStatus === ResultReviewStatus.APPROVED) {
      throw AppError.conflict("This student is already approved");
    }

    const blockers = getReviewBlockers(enrollment);
    if (blockers.length) throw AppError.badRequest(blockers.join(". "));

    return tx.studentTermEnrollment.update({
      where: { id: enrollment.id },
      data: {
        reviewStatus: ResultReviewStatus.APPROVED,
        reviewedById: reviewer.userId,
        reviewedAt: new Date(),
        reviewRemarks: remarks || null,
      },
      select: { id: true, reviewStatus: true },
    });
  });

/** Sends selected courses back: the teacher can edit and finalize them again */
const returnStudent = async (
  reviewer: IReviewer,
  termId: string,
  enrollmentId: string,
  resultIds: string[],
  remarks: string,
) =>
  decideOnStudent(reviewer, termId, enrollmentId, async (tx, enrollment) => {
    const { count } = await tx.studentCourseResult.updateMany({
      where: {
        id: { in: resultIds },
        enrollmentId: enrollment.id,
        isFinalized: true,
        offeredCourseId: { not: null },
      },
      data: { isFinalized: false, finalizedAt: null, returnRemarks: remarks },
    });
    if (count !== new Set(resultIds).size) {
      throw AppError.badRequest("Only finalized results can be returned");
    }

    return tx.studentTermEnrollment.update({
      where: { id: enrollment.id },
      data: {
        reviewStatus: ResultReviewStatus.RETURNED,
        reviewedById: reviewer.userId,
        reviewedAt: new Date(),
        reviewRemarks: remarks,
      },
      select: { id: true, reviewStatus: true },
    });
  });

// ---------- Hand-off ----------

/** Locks the term and checks that the discipline can still be handed over */
const lockForSubmission = async (
  tx: Tx,
  termId: string,
  disciplineId: string,
) => {
  const term = await lockTerm(tx, termId, "UPDATE");
  assertTermAllows(term, "RESULTS");
  if (term.resultsPublishedAt) {
    throw AppError.conflict("Results of this term are already published");
  }

  const submission = await tx.disciplineTermResult.findUnique({
    where: { termId_disciplineId: { termId, disciplineId } },
  });
  if (submission?.status === DisciplineResultStatus.SUBMITTED) {
    throw AppError.conflict("Your discipline's results are already submitted");
  }
  return term;
};

const markSubmitted = (
  tx: Tx,
  termId: string,
  disciplineId: string,
  userId: string,
) => {
  const data = {
    status: DisciplineResultStatus.SUBMITTED,
    submittedById: userId,
    submittedAt: new Date(),
    remarks: null,
  };
  return tx.disciplineTermResult.upsert({
    where: { termId_disciplineId: { termId, disciplineId } },
    create: { termId, disciplineId, ...data },
    update: data,
  });
};

const submitDiscipline = async (reviewer: IReviewer, termId: string) => {
  const disciplineId = staffDiscipline(reviewer);
  const notified: string[] = [];

  const result = await prisma.$transaction(async (tx) => {
    await lockForSubmission(tx, termId, disciplineId);

    const enrollments = await tx.studentTermEnrollment.findMany({
      where: reviewableEnrollments(termId, disciplineId),
      select: { reviewStatus: true },
    });
    if (!enrollments.length) {
      throw AppError.badRequest("There are no student results to submit");
    }
    const open = enrollments.filter(
      (e) => e.reviewStatus !== ResultReviewStatus.APPROVED,
    ).length;
    if (open > 0) {
      throw AppError.conflict(
        `${open} student(s) are not approved yet. Approve everyone before submitting`,
      );
    }

    const submission = await markSubmitted(
      tx,
      termId,
      disciplineId,
      reviewer.userId,
    );
    notified.push(...(await notifyResultsSubmitted(tx, submission.id)));
    return submission;
  }, TX_OPTIONS);

  await announceNotifications(notified);
  return result;
};

/**
 * Approves every student of the staff member's discipline and hands it over, all
 * or nothing. Current term only. One unfinalized course stops the whole step.
 */
const approveAndSubmitDiscipline = async (
  reviewer: IReviewer,
  termId: string,
  reviewToken: string,
) => {
  const disciplineId = staffDiscipline(reviewer);
  const notified: string[] = [];

  const result = await prisma.$transaction(async (tx) => {
    const term = await lockForSubmission(tx, termId, disciplineId);
    if (!term.isCurrent) {
      throw AppError.conflict(
        `${term.name} is not the current academic term, so its results cannot be approved all at once`,
      );
    }

    const where = reviewableEnrollments(termId, disciplineId);
    const ids = await tx.studentTermEnrollment.findMany({
      where,
      select: { id: true },
    });
    if (!ids.length) {
      throw AppError.badRequest("There are no student results to submit");
    }
    await lockEnrollments(
      tx,
      ids.map(({ id }) => id),
    );

    // Read behind the locks: nothing below can change until the commit
    const enrollments = await tx.studentTermEnrollment.findMany({
      where,
      select: reviewSelect(termId),
    });
    const students = enrollments.map((e) => toReviewStudent(e, new Map()));

    const blocked = students.filter((student) => student.blockers.length);
    if (blocked.length) {
      throw AppError.conflict(
        `${blocked.length} student(s) still have unfinished results: ${blocked
          .slice(0, 5)
          .map((student) => student.studentId)
          .join(", ")}${blocked.length > 5 ? ", ..." : ""}`,
      );
    }
    if (getReviewToken(students) !== reviewToken) {
      throw AppError.conflict(
        "Some results changed since you opened the list. Check them again before submitting",
      );
    }

    // Students approved earlier keep their own reviewer and date
    const { count } = await tx.studentTermEnrollment.updateMany({
      where: {
        id: { in: enrollments.map((e) => e.id) },
        reviewStatus: { not: ResultReviewStatus.APPROVED },
      },
      data: {
        reviewStatus: ResultReviewStatus.APPROVED,
        reviewedById: reviewer.userId,
        reviewedAt: new Date(),
        reviewRemarks: null,
      },
    });
    const submission = await markSubmitted(
      tx,
      termId,
      disciplineId,
      reviewer.userId,
    );

    notified.push(...(await notifyResultsSubmitted(tx, submission.id)));

    return { submission, approved: count, total: students.length };
  }, TX_OPTIONS);

  await announceNotifications(notified);
  return result;
};

/** SUPER_ADMIN recheck: hands a discipline back to its staff */
const returnDiscipline = async (
  reviewer: IReviewer,
  termId: string,
  disciplineId: string,
  remarks: string,
) =>
  prisma.$transaction(async (tx) => {
    const term = await lockTerm(tx, termId, "UPDATE");
    if (term.resultsPublishedAt) {
      throw AppError.conflict("Results of this term are already published");
    }

    const { count } = await tx.disciplineTermResult.updateMany({
      where: {
        termId,
        disciplineId,
        status: DisciplineResultStatus.SUBMITTED,
      },
      data: {
        status: DisciplineResultStatus.RETURNED,
        returnedById: reviewer.userId,
        returnedAt: new Date(),
        remarks,
      },
    });
    if (!count) {
      throw AppError.conflict("This discipline has not submitted its results");
    }

    return { termId, disciplineId, status: DisciplineResultStatus.RETURNED };
  }, TX_OPTIONS);

export const resultReviewService = {
  getOverview,
  getDisciplineReview,
  approveStudent,
  returnStudent,
  submitDiscipline,
  approveAndSubmitDiscipline,
  returnDiscipline,
};
