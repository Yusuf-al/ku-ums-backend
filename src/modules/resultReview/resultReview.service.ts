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
  assertTermAllows,
  lockEnrollments,
  lockTerm,
} from "../../utils/termLifecycle";
import {
  IDisciplineProgress,
  IReviewCourse,
  IReviewer,
  IReviewStudent,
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
  resultsPublishedAt: true,
} satisfies Prisma.AcademicTermSelect;

const findTerm = async (termId: string) => {
  const term = await prisma.academicTerm.findUnique({
    where: { id: termId },
    select: termSelect,
  });
  if (!term) throw AppError.notFound("Academic term not found");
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
 */
const getDisciplineReview = async (
  reviewer: IReviewer,
  termId: string,
  requestedDisciplineId?: string,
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
  const students = enrollments.map((e) => toReviewStudent(e, names));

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
      students.length > 0 &&
      students.every((s) => s.reviewStatus === ResultReviewStatus.APPROVED),
    students,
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

const submitDiscipline = async (reviewer: IReviewer, termId: string) => {
  const disciplineId = staffDiscipline(reviewer);

  return prisma.$transaction(async (tx) => {
    const term = await lockTerm(tx, termId, "UPDATE");
    assertTermAllows(term, "RESULTS");
    if (term.resultsPublishedAt) {
      throw AppError.conflict("Results of this term are already published");
    }

    const key = { termId_disciplineId: { termId, disciplineId } };
    const submission = await tx.disciplineTermResult.findUnique({ where: key });
    if (submission?.status === DisciplineResultStatus.SUBMITTED) {
      throw AppError.conflict(
        "Your discipline's results are already submitted",
      );
    }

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

    const data = {
      status: DisciplineResultStatus.SUBMITTED,
      submittedById: reviewer.userId,
      submittedAt: new Date(),
      remarks: null,
    };
    return tx.disciplineTermResult.upsert({
      where: key,
      create: { termId, disciplineId, ...data },
      update: data,
    });
  }, TX_OPTIONS);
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
  returnDiscipline,
};
