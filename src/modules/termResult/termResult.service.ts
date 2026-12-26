import { Prisma } from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { isResultPageType } from "../../utils/assessmentSection";
import {
  computeTotals,
  deriveStanding,
  round2,
  toNum,
} from "../../utils/grading";

type Tx = Prisma.TransactionClient;

const courseSelect = { courseCode: true, title: true, credit: true } as const;

const byTermOrder = (
  a: { startDate: Date; year: string; termNo: string },
  b: { startDate: Date; year: string; termNo: string },
) =>
  a.startDate.getTime() - b.startDate.getTime() ||
  a.year.localeCompare(b.year, undefined, { numeric: true }) ||
  a.termNo.localeCompare(b.termNo, undefined, { numeric: true });

const publishTermResults = async (termId: string) => {
  const term = await prisma.academicTerm.findUnique({
    where: { id: termId },
    select: { id: true, status: true },
  });
  if (!term) throw AppError.notFound("Academic term not found");
  if (term.status !== "COMPLETED") {
    throw AppError.conflict(
      "Results can only be published for a COMPLETED term",
    );
  }

  const enrollments = await prisma.studentTermEnrollment.findMany({
    where: { termId },
    select: {
      id: true,
      studentId: true,
      resultPublishedAt: true,
      courseResults: {
        select: {
          id: true,
          gradePoint: true,
          letterGrade: true,
          creditsEarned: true,
          isFinalized: true,
          offeredCourse: { select: { course: { select: courseSelect } } },
        },
      },
    },
  });

  if (enrollments.length === 0)
    throw AppError.notFound("No enrollments found for this term");

  const pending = enrollments.filter((e) => !e.resultPublishedAt);
  if (pending.length === 0)
    throw AppError.conflict("Results already published for this term");

  const unfinalized = pending.flatMap((e) =>
    e.courseResults
      .filter((r) => !r.isFinalized || r.gradePoint === null || !r.letterGrade)
      .map((r) => r.id),
  );
  if (unfinalized.length > 0) {
    throw AppError.conflict(
      `${unfinalized.length} course result(s) are not finalized. Finalize them before publishing.`,
    );
  }

  const publishedAt = new Date();

  await prisma.$transaction(
    async (tx) => {
      for (const e of pending) {
        const totals = computeTotals(
          e.courseResults.map((r) => ({
            gradePoint: toNum(r.gradePoint),
            credits: toNum(r.offeredCourse.course.credit),
            creditsEarned: toNum(r.creditsEarned),
          })),
        );
        await tx.studentTermEnrollment.update({
          where: { id: e.id },
          data: {
            termGpa: totals.gpa,
            creditsAttempted: totals.creditsAttempted,
            creditsEarned: totals.creditsEarned,
            resultPublishedAt: publishedAt,
          },
        });
      }
      for (const studentId of new Set(pending.map((e) => e.studentId))) {
        await recomputeStudentCumulative(tx, studentId);
      }
    },
    { timeout: 60_000 },
  );

  return { termId, publishedEnrollments: pending.length, publishedAt };
};

const recomputeStudentCumulative = async (tx: Tx, studentId: string) => {
  const published = await tx.studentTermEnrollment.findMany({
    where: { studentId, resultPublishedAt: { not: null } },
    select: {
      id: true,
      term: { select: { startDate: true, year: true, termNo: true } },
      courseResults: {
        select: {
          gradePoint: true,
          creditsEarned: true,
          offeredCourse: { select: { course: { select: { credit: true } } } },
        },
      },
    },
  });
  published.sort((a, b) => byTermOrder(a.term, b.term));

  let qp = 0;
  let attempted = 0;
  let earned = 0;

  for (const e of published) {
    const t = computeTotals(
      e.courseResults.map((r) => ({
        gradePoint: toNum(r.gradePoint),
        credits: toNum(r.offeredCourse.course.credit),
        creditsEarned: toNum(r.creditsEarned),
      })),
    );
    qp += t.qualityPoints;
    attempted += t.creditsAttempted;
    earned += t.creditsEarned;

    await tx.studentTermEnrollment.update({
      where: { id: e.id },
      data: { cumulativeGpa: attempted > 0 ? round2(qp / attempted) : 0 },
    });
  }

  const cgpa = attempted > 0 ? round2(qp / attempted) : 0;
  const data = {
    cumulativeGpa: cgpa,
    totalCreditsAttempted: attempted,
    totalCreditsEarned: earned,
    academicStanding: deriveStanding(cgpa),
  };
  await tx.studentAcademicProfile.upsert({
    where: { studentId },
    create: { studentId, ...data },
    update: data,
  });
};

type TermResultOptions = {
  /** true for students: drafts are invisible */
  publishedOnly: boolean;
  includeAssessments?: boolean;
};

const getTermResult = async (
  studentId: string,
  termId: string,
  { publishedOnly, includeAssessments = false }: TermResultOptions,
) => {
  const enrollment = await prisma.studentTermEnrollment.findUnique({
    where: { studentId_termId: { studentId, termId } },
    select: {
      id: true,
      termGpa: true,
      cumulativeGpa: true,
      creditsAttempted: true,
      creditsEarned: true,
      resultPublishedAt: true,
      term: {
        select: {
          id: true,
          name: true,
          year: true,
          termNo: true,
          academicSession: true,
        },
      },
      courseResults: {
        select: {
          id: true,
          finalExamMarks: true,
          autoAttendanceMarks: true,
          attendanceMarksOverride: true,
          totalMarks: true,
          gradePoint: true,
          letterGrade: true,
          creditsEarned: true,
          isFinalized: true,
          finalizedAt: true,
          offeredCourse: {
            select: { id: true, course: { select: courseSelect } },
          },
          ...(includeAssessments
            ? {
                assessmentMarks: {
                  select: {
                    id: true,
                    marksObtained: true,
                    remarks: true,
                    evaluatedAt: true,
                    assessmentComponent: {
                      select: {
                        id: true,
                        name: true,
                        type: true,
                        maxMarks: true,
                        section: true,
                        isRequired: true,
                        displayOrder: true,
                      },
                    },
                  },
                },
              }
            : {}),
        },
      },
    },
  });

  if (!enrollment)
    throw AppError.notFound("Enrollment not found for this term");

  const isPublished = !!enrollment.resultPublishedAt;
  if (publishedOnly && !isPublished)
    throw AppError.notFound("Result not published yet");

  const courses = enrollment.courseResults.map((r: any) => ({
    id: r.id,
    offeredCourseId: r.offeredCourse.id,
    courseCode: r.offeredCourse.course.courseCode,
    title: r.offeredCourse.course.title,
    credits: toNum(r.offeredCourse.course.credit),
    finalExamMarks: r.finalExamMarks === null ? null : toNum(r.finalExamMarks),
    attendanceMarks:
      r.attendanceMarksOverride === null && r.autoAttendanceMarks === null
        ? null
        : toNum(r.attendanceMarksOverride ?? r.autoAttendanceMarks),
    totalMarks: r.totalMarks === null ? null : toNum(r.totalMarks),
    gradePoint: r.gradePoint === null ? null : toNum(r.gradePoint),
    letterGrade: r.letterGrade,
    creditsEarned: r.creditsEarned === null ? null : toNum(r.creditsEarned),
    isFinalized: r.isFinalized,
    finalizedAt: r.finalizedAt,
    ...(includeAssessments
      ? {
          assessments: (r.assessmentMarks ?? [])
            // older components; finalExamMarks / attendanceMarks are what counts
            .filter((m: any) => !isResultPageType(m.assessmentComponent.type))
            .map((m: any) => ({
              id: m.id,
              componentId: m.assessmentComponent.id,
              name: m.assessmentComponent.name,
              type: m.assessmentComponent.type,
              maxMarks: toNum(m.assessmentComponent.maxMarks),
              section: m.assessmentComponent.section,
              isRequired: m.assessmentComponent.isRequired,
              displayOrder: m.assessmentComponent.displayOrder,
              marksObtained:
                m.marksObtained === null ? null : toNum(m.marksObtained),
              remarks: m.remarks,
              evaluatedAt: m.evaluatedAt,
            }))
            .sort((a: any, b: any) => a.displayOrder - b.displayOrder),
        }
      : {}),
  }));

  if (isPublished) {
    return {
      status: "PUBLISHED" as const,
      isProvisional: false,
      term: enrollment.term,
      courses,
      summary: {
        termGpa: toNum(enrollment.termGpa),
        cumulativeGpa: toNum(enrollment.cumulativeGpa),
        creditsAttempted: toNum(enrollment.creditsAttempted),
        creditsEarned: toNum(enrollment.creditsEarned),
        resultPublishedAt: enrollment.resultPublishedAt,
      },
    };
  }

  // Staff-only draft view: provisional numbers from finalized courses
  const t = computeTotals(
    courses
      .filter((c) => c.isFinalized && c.gradePoint !== null)
      .map((c) => ({
        gradePoint: c.gradePoint as number,
        credits: c.credits,
        creditsEarned: c.creditsEarned ?? 0,
      })),
  );
  return {
    status: "DRAFT" as const,
    isProvisional: true,
    term: enrollment.term,
    courses,
    summary: {
      termGpa: t.gpa,
      cumulativeGpa: null,
      creditsAttempted: t.creditsAttempted,
      creditsEarned: t.creditsEarned,
      resultPublishedAt: null,
    },
  };
};

const getCumulativeResult = async (studentId: string) => {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { id: true },
  });
  if (!student) throw AppError.notFound("Student not found");

  const [profile, enrollments] = await Promise.all([
    prisma.studentAcademicProfile.findUnique({ where: { studentId } }),
    prisma.studentTermEnrollment.findMany({
      where: { studentId, resultPublishedAt: { not: null } }, // published only
      select: {
        termGpa: true,
        cumulativeGpa: true,
        creditsAttempted: true,
        creditsEarned: true,
        resultPublishedAt: true,
        term: {
          select: {
            id: true,
            name: true,
            year: true,
            termNo: true,
            startDate: true,
          },
        },
      },
    }),
  ]);

  if (!profile || enrollments.length === 0) {
    throw AppError.notFound("No published results yet");
  }

  enrollments.sort((a, b) => byTermOrder(a.term, b.term));

  return {
    cumulativeGpa: toNum(profile.cumulativeGpa),
    totalCreditsAttempted: toNum(profile.totalCreditsAttempted),
    totalCreditsEarned: toNum(profile.totalCreditsEarned),
    academicStanding: profile.academicStanding,
    terms: enrollments.map((e) => ({
      termId: e.term.id,
      termName: e.term.name,
      year: e.term.year,
      termNo: e.term.termNo,
      termGpa: toNum(e.termGpa),
      cumulativeGpa: toNum(e.cumulativeGpa),
      creditsAttempted: toNum(e.creditsAttempted),
      creditsEarned: toNum(e.creditsEarned),
      resultPublishedAt: e.resultPublishedAt,
    })),
  };
};

/* Student-facing wrappers (published only) */
const myTermResult = (
  studentId: string,
  termId: string,
  includeAssessments = false,
) =>
  getTermResult(studentId, termId, { publishedOnly: true, includeAssessments });

const myCumulativeResult = (studentId: string) =>
  getCumulativeResult(studentId);

/* Staff-facing wrapper (drafts visible, clearly marked) */
const getStudentTermResult = (
  studentId: string,
  termId: string,
  includeAssessments = false,
) =>
  getTermResult(studentId, termId, {
    publishedOnly: false,
    includeAssessments,
  });

export const TermResultService = {
  publishTermResults,
  myTermResult,
  myCumulativeResult,
  getStudentTermResult,
  getStudentCumulativeResult: getCumulativeResult,
};
