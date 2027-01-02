import { randomUUID } from "crypto";
import { Prisma, UserRole } from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { isResultPageType } from "../../utils/assessmentSection";
import {
  computeTotals,
  deriveStanding,
  round2,
  toNum,
} from "../../utils/grading";

import { snapshotTermResults } from "../../utils/resultSnapshot";
import { assertTermAllows, lockTerm } from "../../utils/termLifecycle";
import {
  announceNotifications,
  notifyResultsPublished,
} from "../notification/notification.events";
import { reviewableEnrollments } from "../resultReview/resultReview.rules";
import {
  getDisciplineProgress,
  isReadyToPublish,
} from "../resultReview/resultReview.service";

type Tx = Prisma.TransactionClient;

const courseSelect = { courseCode: true, title: true, credit: true } as const;

const byTermOrder = (
  a: { startDate: Date; year: string; termNo: string },
  b: { startDate: Date; year: string; termNo: string },
) =>
  a.startDate.getTime() - b.startDate.getTime() ||
  a.year.localeCompare(b.year, undefined, { numeric: true }) ||
  a.termNo.localeCompare(b.termNo, undefined, { numeric: true });

/** Published results read their snapshot; the course only fills in for drafts */
const creditOf = (r: {
  courseCredit: Prisma.Decimal | null;
  offeredCourse: { course: { credit: Prisma.Decimal } } | null;
}) => toNum(r.courseCredit ?? r.offeredCourse?.course.credit);

const gradedSelect = {
  gradePoint: true,
  creditsEarned: true,
  courseCredit: true,
  offeredCourse: { select: { course: { select: { credit: true } } } },
} satisfies Prisma.StudentCourseResultSelect;

const totalsOf = (
  results: Prisma.StudentCourseResultGetPayload<{
    select: typeof gradedSelect;
  }>[],
) =>
  computeTotals(
    results.map((r) => ({
      gradePoint: toNum(r.gradePoint),
      credits: creditOf(r),
      creditsEarned: toNum(r.creditsEarned),
    })),
  );

/**
 * Publishes the whole term at once: term GPA, CGPA of every term from here on and
 * the academic profiles. The term lock keeps teachers, staff and a second publish
 * out, and the review gate is checked again behind it.
 */
const publishTermResults = async (termId: string, userId: string) => {
  const notified: string[] = [];
  const result = await prisma.$transaction(
    async (tx) => {
      const term = await lockTerm(tx, termId, "UPDATE");
      assertTermAllows(term, "RESULTS");
      if (term.resultsPublishedAt) {
        throw AppError.conflict("Results already published for this term");
      }

      const progress = await getDisciplineProgress(tx, termId);
      if (!progress.length) {
        throw AppError.notFound("No student results found for this term");
      }
      if (!isReadyToPublish(progress)) {
        const waiting = progress.filter(
          (d) => d.status !== "SUBMITTED" || d.approved !== d.total,
        );
        throw AppError.conflict(
          `Not every discipline has submitted its results: ${waiting
            .map((d) => `${d.discipline.name} (${d.approved}/${d.total})`)
            .join(", ")}`,
        );
      }

      await snapshotTermResults(tx, termId);

      const publishedAt = new Date();
      const { count } = await tx.studentTermEnrollment.updateMany({
        where: { ...reviewableEnrollments(termId), resultPublishedAt: null },
        data: { resultPublishedAt: publishedAt },
      });
      if (!count) {
        throw AppError.conflict("Results already published for this term");
      }

      await tx.academicTerm.update({
        where: { id: termId },
        data: {
          resultsPublishedAt: publishedAt,
          resultsPublishedById: userId,
        },
      });

      const enrollments = await tx.studentTermEnrollment.findMany({
        where: { termId, resultPublishedAt: publishedAt },
        select: { studentId: true },
      });
      await recomputeCumulative(
        tx,
        enrollments.map((e) => e.studentId),
      );

      notified.push(...(await notifyResultsPublished(tx, term, publishedAt)));

      return { termId, publishedEnrollments: count, publishedAt };
    },
    { maxWait: 10_000, timeout: 120_000 },
  );

  await announceNotifications(notified);
  return result;
};

/** Two bulk writes instead of several queries per student */
const recomputeCumulative = async (tx: Tx, studentIds: string[]) => {
  const published = await tx.studentTermEnrollment.findMany({
    where: {
      studentId: { in: studentIds },
      resultPublishedAt: { not: null },
    },
    select: {
      id: true,
      studentId: true,
      term: { select: { startDate: true, year: true, termNo: true } },
      courseResults: { where: { isFinalized: true }, select: gradedSelect },
    },
  });
  published.sort((a, b) => byTermOrder(a.term, b.term));

  const running = new Map<
    string,
    { qp: number; attempted: number; earned: number }
  >();

  const terms = published.map((e) => {
    const t = totalsOf(e.courseResults);
    const r = running.get(e.studentId) ?? { qp: 0, attempted: 0, earned: 0 };
    r.qp += t.qualityPoints;
    r.attempted += t.creditsAttempted;
    r.earned += t.creditsEarned;
    running.set(e.studentId, r);

    return {
      id: e.id,
      gpa: t.gpa,
      cgpa: r.attempted > 0 ? round2(r.qp / r.attempted) : 0,
      attempted: t.creditsAttempted,
      earned: t.creditsEarned,
    };
  });

  const profiles = [...running].map(([studentId, r]) => {
    const cgpa = r.attempted > 0 ? round2(r.qp / r.attempted) : 0;
    return {
      id: randomUUID(),
      studentId,
      cgpa,
      attempted: r.attempted,
      earned: r.earned,
      standing: deriveStanding(cgpa),
    };
  });

  await tx.$executeRaw`
    UPDATE "student_term_enrollments" e
    SET "termGpa" = d.gpa,
        "cumulativeGpa" = d.cgpa,
        "creditsAttempted" = d.attempted,
        "creditsEarned" = d.earned,
        "updatedAt" = now()
    FROM jsonb_to_recordset(${JSON.stringify(terms)}::jsonb)
      AS d(id text, gpa numeric, cgpa numeric, attempted numeric, earned numeric)
    WHERE e."id" = d.id`;

  // SUSPENDED and GRADUATED are set by people, so a new CGPA must not undo them
  await tx.$executeRaw`
    INSERT INTO "student_academic_profiles"
      ("id", "studentId", "cumulativeGpa", "totalCreditsAttempted", "totalCreditsEarned", "academicStanding", "updatedAt")
    SELECT d.id, d."studentId", d.cgpa, d.attempted, d.earned, d.standing::"AcademicStanding", now()
    FROM jsonb_to_recordset(${JSON.stringify(profiles)}::jsonb)
      AS d(id text, "studentId" text, cgpa numeric, attempted numeric, earned numeric, standing text)
    ON CONFLICT ("studentId") DO UPDATE
    SET "cumulativeGpa" = EXCLUDED."cumulativeGpa",
        "totalCreditsAttempted" = EXCLUDED."totalCreditsAttempted",
        "totalCreditsEarned" = EXCLUDED."totalCreditsEarned",
        "academicStanding" = CASE
          WHEN "student_academic_profiles"."academicStanding" IN ('SUSPENDED', 'GRADUATED')
          THEN "student_academic_profiles"."academicStanding"
          ELSE EXCLUDED."academicStanding" END,
        "updatedAt" = now()`;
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
          offeredCourseId: true,
          courseCode: true,
          courseTitle: true,
          courseCredit: true,
          assessmentBreakdown: true,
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
            select: { course: { select: courseSelect } },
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

  // A published term shows only the results that were part of it
  const visibleResults = isPublished
    ? enrollment.courseResults.filter((r) => r.isFinalized)
    : enrollment.courseResults;

  const courses = visibleResults.map((r: any) => ({
    id: r.id,
    offeredCourseId: r.offeredCourseId,
    courseCode: r.courseCode ?? r.offeredCourse?.course.courseCode,
    title: r.courseTitle ?? r.offeredCourse?.course.title,
    credits: creditOf(r),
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
          assessments:
            r.assessmentBreakdown ??
            (r.assessmentMarks ?? [])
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
  courses.sort((a, b) =>
    String(a.courseCode).localeCompare(String(b.courseCode)),
  );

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

/**
 * The whole result card: every published term with its courses, oldest first.
 * Empty instead of "not found" when nothing is published yet.
 */
const getResultCard = async (studentId: string) => {
  const [profile, enrollments] = await Promise.all([
    prisma.studentAcademicProfile.findUnique({ where: { studentId } }),
    prisma.studentTermEnrollment.findMany({
      where: { studentId, resultPublishedAt: { not: null } },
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
            academicSession: true,
            startDate: true,
          },
        },
        courseResults: {
          where: { isFinalized: true },
          select: {
            id: true,
            courseCode: true,
            courseTitle: true,
            courseCredit: true,
            totalMarks: true,
            gradePoint: true,
            letterGrade: true,
            creditsEarned: true,
            offeredCourse: { select: { course: { select: courseSelect } } },
          },
        },
      },
    }),
  ]);

  enrollments.sort((a, b) => byTermOrder(a.term, b.term));

  return {
    cumulativeGpa:
      profile && enrollments.length ? toNum(profile.cumulativeGpa) : null,
    totalCreditsAttempted: toNum(profile?.totalCreditsAttempted),
    totalCreditsEarned: toNum(profile?.totalCreditsEarned),
    academicStanding: profile?.academicStanding ?? null,
    terms: enrollments.map(({ term: { startDate, ...term }, ...e }) => ({
      term,
      termGpa: toNum(e.termGpa),
      cumulativeGpa: toNum(e.cumulativeGpa),
      creditsAttempted: toNum(e.creditsAttempted),
      creditsEarned: toNum(e.creditsEarned),
      resultPublishedAt: e.resultPublishedAt,
      courses: e.courseResults
        .map((r) => ({
          id: r.id,
          courseCode: r.courseCode ?? r.offeredCourse?.course.courseCode ?? "",
          title: r.courseTitle ?? r.offeredCourse?.course.title ?? "",
          credits: creditOf(r),
          totalMarks: r.totalMarks === null ? null : toNum(r.totalMarks),
          gradePoint: r.gradePoint === null ? null : toNum(r.gradePoint),
          letterGrade: r.letterGrade,
          creditsEarned: toNum(r.creditsEarned),
        }))
        .sort((a, b) => a.courseCode.localeCompare(b.courseCode)),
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

/**
 * Staff-facing wrapper. Drafts belong to the review workflow, so only a super
 * admin sees them here, and only once every discipline has submitted.
 */
const getStudentTermResult = async (
  role: UserRole,
  studentId: string,
  termId: string,
  includeAssessments = false,
) =>
  getTermResult(studentId, termId, {
    publishedOnly:
      role !== UserRole.SUPER_ADMIN ||
      !isReadyToPublish(await getDisciplineProgress(prisma, termId)),
    includeAssessments,
  });

export const TermResultService = {
  publishTermResults,
  myTermResult,
  myCumulativeResult,
  getStudentTermResult,
  getStudentCumulativeResult: getCumulativeResult,
  getResultCard,
};
