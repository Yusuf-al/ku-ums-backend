// courseResult.service.ts

import {
  AssessmentType,
  AttendanceStatus,
  Prisma,
} from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import {
  ATTENDANCE_BRACKETS,
  BEST_OTHER_COUNT,
  GRADE_SCALE,
  PASS_MIN_GRADE_POINT,
  WEIGHTS,
} from "../../utils/resultCalculate";
import {
  IAttendanceBreakdown,
  IComputedCourseResult,
  IFinalizeCourseResultInput,
  IGenerateCourseResultInput,
  IGenerateCourseResultSummary,
  IOtherAssessmentItem,
} from "./result.interface";
import { ListCourseResultsQuery } from "./result.validation";

/* ------------------------------------------------------------------ */
/* Decimal helpers                                                     */
/* ------------------------------------------------------------------ */

type DecimalInput = string | number | Prisma.Decimal;

const D = (v: DecimalInput) => new Prisma.Decimal(v);
const round2 = (d: Prisma.Decimal) =>
  d.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

/* ------------------------------------------------------------------ */
/* Pure calculation helpers (easy to unit-test)                        */
/* ------------------------------------------------------------------ */

export const calcAttendance = (
  attended: number,
  counted: number,
): IAttendanceBreakdown => {
  if (counted === 0)
    return { totalCounted: 0, attended: 0, percentage: 0, marks: 0 };

  const pct = D(attended).div(counted).mul(100); // unrounded – used for brackets
  const bracket = ATTENDANCE_BRACKETS.find((b) => pct.gte(b.min))!;

  return {
    totalCounted: counted,
    attended,
    percentage: round2(pct).toNumber(),
    marks: bracket.marks,
  };
};

export const calcGrade = (total: Prisma.Decimal) => {
  const g =
    GRADE_SCALE.find((s) => total.gte(s.min)) ??
    GRADE_SCALE[GRADE_SCALE.length - 1];
  return { letterGrade: g!.letter, gradePoint: g!.point };
};

const clampRatio = (obtained: Prisma.Decimal, max: Prisma.Decimal) => {
  if (max.lte(0)) return D(0);
  const r = obtained.div(max);
  return r.lt(0) ? D(0) : r.gt(1) ? D(1) : r;
};

/* ------------------------------------------------------------------ */
/* Authorization                                                       */
/* ------------------------------------------------------------------ */

/** Teacher must be assigned to the offered course. */
const assertTeacherAssigned = async (
  teacherId: string,
  offeredCourseId: string,
) => {
  const offeredCourse = await prisma.offeredCourse.findUnique({
    where: { id: offeredCourseId },
    select: { id: true },
  });

  if (!offeredCourse) {
    throw AppError.notFound("Offered course not found");
  }

  const assignment = await prisma.offeredCourseInstructor.findFirst({
    where: { offeredCourseId, teacherId },
    select: { id: true },
  });

  if (!assignment) {
    throw AppError.forbidden("You are not assigned to this offered course");
  }
};

/* ------------------------------------------------------------------ */
/* Core computation                                                    */
/* ------------------------------------------------------------------ */

const loadAndCompute = async (
  tx: Prisma.TransactionClient,
  offeredCourseId: string,
  studentIds?: string[],
) => {
  const offered = await tx.offeredCourse.findUnique({
    where: { id: offeredCourseId },
    select: {
      id: true,
      termId: true,
      course: {
        select: { id: true, credit: true, courseCode: true, title: true },
      },
      term: { select: { name: true } },
    },
  });

  if (!offered) {
    throw AppError.notFound("Offered course not found");
  }

  const credit = D(offered.course.credit as DecimalInput);

  // 1) Registered students for this offered course
  const regs = await tx.studentTermRegistrationCourse.findMany({
    where: {
      offeredCourseId,
      ...(studentIds
        ? { registration: { studentId: { in: studentIds } } }
        : {}),
    },
    select: {
      registration: {
        select: {
          studentId: true,
          student: {
            select: {
              id: true,
              studentId: true,
              user: { select: { name: true } },
            },
          },
        },
      },
    },
  });

  const registeredIds = [...new Set(regs.map((r) => r.registration.studentId))];

  if (!registeredIds.length) {
    throw AppError.notFound("No registered students found for this course");
  }

  const studentInfo = new Map(
    regs.map((r) => [r.registration.studentId, r.registration.student]),
  );

  // 2) Term enrollments (result rows hang off enrollment)
  const enrollments = await tx.studentTermEnrollment.findMany({
    where: { termId: offered.termId, studentId: { in: registeredIds } },
    select: { id: true, studentId: true },
  });

  const enrollmentByStudent = new Map(
    enrollments.map((e) => [e.studentId, e.id]),
  );
  const skippedNoEnrollment = registeredIds.filter(
    (id) => !enrollmentByStudent.has(id),
  );
  const studentsToProcess = registeredIds.filter((id) =>
    enrollmentByStudent.has(id),
  );

  // 3) Assessment components + existing results/marks
  const components = await tx.courseAssessmentComponent.findMany({
    where: { offeredCourseId },
    select: { id: true, name: true, type: true, maxMarks: true },
  });

  const finalComp = components.find(
    (c) => c.type === AssessmentType.FINAL_EXAM,
  );
  const otherComps = components.filter(
    (c) =>
      c.type !== AssessmentType.FINAL_EXAM &&
      c.type !== AssessmentType.ATTENDANCE,
  );

  const existing = await tx.studentCourseResult.findMany({
    where: {
      offeredCourseId,
      enrollment: { studentId: { in: studentsToProcess } },
    },
    select: {
      id: true,
      isFinalized: true,
      enrollment: { select: { studentId: true } },
      assessmentMarks: {
        select: { assessmentComponentId: true, marksObtained: true },
      },
    },
  });

  const existingByStudent = new Map(
    existing.map((r) => [r.enrollment.studentId, r]),
  );

  // 4) Attendance – single grouped query (no N+1)
  const attGroups = await tx.studentAttendance.groupBy({
    by: ["studentId", "status"],
    where: {
      studentId: { in: studentsToProcess },
      // only PRESENT / ABSENT sessions count (same rule as the teacher attendance view)
      status: { in: [AttendanceStatus.PRESENT, AttendanceStatus.ABSENT] },
      classSession: { classSchedule: { offeredCourseId } },
    },
    _count: { _all: true },
  });

  const attMap = new Map<string, { attended: number; counted: number }>();
  for (const g of attGroups) {
    const cur = attMap.get(g.studentId) ?? { attended: 0, counted: 0 };
    cur.counted += g._count._all;
    if (g.status === AttendanceStatus.PRESENT) cur.attended += g._count._all;
    attMap.set(g.studentId, cur);
  }

  // 5) Compute
  const computed: IComputedCourseResult[] = studentsToProcess.map(
    (studentId) => {
      const warnings: string[] = [];
      const prev = existingByStudent.get(studentId);

      const markByComp = new Map<string, DecimalInput | null>(
        (prev?.assessmentMarks ?? []).map(
          (m) =>
            [
              m.assessmentComponentId,
              m.marksObtained as DecimalInput | null,
            ] as const,
        ),
      );

      // Final exam -> 60
      let finalExamMarks = D(0);
      let missingFinal = false;

      if (!finalComp) {
        missingFinal = true;
        warnings.push("No FINAL_EXAM component defined for this course");
      } else {
        const obtained = markByComp.get(finalComp.id);
        if (obtained == null) {
          missingFinal = true;
          warnings.push("Final exam mark not entered");
        } else {
          const max = D(finalComp.maxMarks as DecimalInput);
          const obtainedD = D(obtained);
          if (obtainedD.gt(max))
            warnings.push("Final exam mark exceeds max; capped");
          finalExamMarks = clampRatio(obtainedD, max).mul(WEIGHTS.FINAL_EXAM);
        }
      }

      // Attendance -> 10
      const a = attMap.get(studentId) ?? { attended: 0, counted: 0 };
      const attendance = calcAttendance(a.attended, a.counted);
      if (a.counted === 0)
        warnings.push("No marked attendance sessions; attendance marks = 0");

      // Other assessments -> best two -> 30 (each slot worth 30/2 = 15)
      const items: IOtherAssessmentItem[] = otherComps.map((c) => {
        const raw = markByComp.get(c.id);
        const max = D(c.maxMarks as DecimalInput);
        const obtained = raw == null ? D(0) : D(raw);

        return {
          componentId: c.id,
          name: c.name,
          type: c.type,
          obtained: obtained.toNumber(),
          maxMarks: max.toNumber(),
          percentage: round2(clampRatio(obtained, max).mul(100)).toNumber(),
          selected: false,
        };
      });

      const ranked = [...items]
        .sort((x, y) => y.percentage - x.percentage)
        .slice(0, BEST_OTHER_COUNT);
      ranked.forEach((r) => (r.selected = true));

      if (items.length < BEST_OTHER_COUNT)
        warnings.push(
          `Only ${items.length} other assessment(s) defined; missing slots score 0`,
        );

      const perSlot = D(WEIGHTS.OTHER).div(BEST_OTHER_COUNT);
      const otherMarks = ranked.reduce(
        (sum, r) =>
          sum.add(clampRatio(D(r.obtained), D(r.maxMarks)).mul(perSlot)),
        D(0),
      );

      // Total
      const total = round2(
        finalExamMarks.add(attendance.marks).add(otherMarks),
      );
      const { letterGrade, gradePoint } = calcGrade(total);
      const creditsEarned = D(gradePoint).gte(PASS_MIN_GRADE_POINT)
        ? credit
        : D(0);

      const info = studentInfo.get(studentId)!;

      return {
        studentId,
        studentUID: info.studentId,
        studentName: info.user.name,
        enrollmentId: enrollmentByStudent.get(studentId)!,
        offeredCourseId,
        finalExamMarks: round2(finalExamMarks).toNumber(),
        attendance,
        otherAssessmentMarks: round2(otherMarks).toNumber(),
        otherAssessments: items,
        totalMarks: total.toNumber(),
        letterGrade,
        gradePoint,
        creditsEarned: creditsEarned.toNumber(),
        isFinalized: false,
        warnings: missingFinal ? [...warnings, "MISSING_FINAL_EXAM"] : warnings,
      };
    },
  );

  const offeredCourse = {
    id: offered.id,
    courseCode: offered.course.courseCode,
    courseTitle: offered.course.title,
    termName: offered.term.name,
  };

  computed.sort((a, b) => a.studentUID.localeCompare(b.studentUID));

  return { computed, existingByStudent, skippedNoEnrollment, offeredCourse };
};

/* ------------------------------------------------------------------ */
/* Public service API                                                  */
/* ------------------------------------------------------------------ */

// POST /:offeredCourseId/results/generate  (teacher)
const generateCourseResults = async (
  teacherId: string,
  offeredCourseId: string,
  input: IGenerateCourseResultInput,
): Promise<IGenerateCourseResultSummary> => {
  await assertTeacherAssigned(teacherId, offeredCourseId);

  const {
    dryRun = false,
    finalize = false,
    overwriteFinalized = false,
    studentIds,
  } = input;

  return prisma.$transaction(
    async (tx) => {
      const {
        computed,
        existingByStudent,
        skippedNoEnrollment,
        offeredCourse,
      } = await loadAndCompute(tx, offeredCourseId, studentIds);

      const skippedFinalized: string[] = [];
      let persisted = 0;
      let finalized = 0;
      const now = new Date();

      for (const r of computed) {
        const prev = existingByStudent.get(r.studentId);

        // Already finalized: keep stored result, but keep the student visible in the response
        if (prev?.isFinalized && !overwriteFinalized) {
          skippedFinalized.push(r.studentId);
          r.isFinalized = true;
          r.warnings.push("ALREADY_FINALIZED");
          continue;
        }

        const canFinalize =
          finalize && !r.warnings.includes("MISSING_FINAL_EXAM");
        if (finalize && !canFinalize)
          r.warnings.push("Not finalized: final exam mark missing");
        r.isFinalized = canFinalize;

        if (dryRun) continue;

        const data = {
          totalMarks: r.totalMarks,
          gradePoint: r.gradePoint,
          letterGrade: r.letterGrade,
          creditsEarned: r.creditsEarned,
          isFinalized: canFinalize,
          finalizedAt: canFinalize ? now : null,
        };

        await tx.studentCourseResult.upsert({
          where: {
            enrollmentId_offeredCourseId: {
              enrollmentId: r.enrollmentId,
              offeredCourseId,
            },
          },
          create: { enrollmentId: r.enrollmentId, offeredCourseId, ...data },
          update: data,
        });

        persisted++;
        if (canFinalize) finalized++;
      }

      return {
        offeredCourseId,
        offeredCourse,
        dryRun,
        processed: computed.length,
        persisted,
        finalized,
        skippedFinalized,
        skippedNoEnrollment,
        results: computed,
      };
    },
    { timeout: 60_000, maxWait: 10_000 },
  );
};

// POST /:offeredCourseId/results/finalize  (teacher)
const finalizeCourseResults = async (
  teacherId: string,
  offeredCourseId: string,
  input: IFinalizeCourseResultInput,
) => {
  await assertTeacherAssigned(teacherId, offeredCourseId);

  const res = await prisma.studentCourseResult.updateMany({
    where: {
      offeredCourseId,
      isFinalized: false,
      totalMarks: { not: null },
      ...(input.studentIds
        ? { enrollment: { studentId: { in: input.studentIds } } }
        : {}),
    },
    data: { isFinalized: true, finalizedAt: new Date() },
  });

  return { offeredCourseId, finalized: res.count };
};

// GET /:offeredCourseId/results  (teacher)
const listCourseResults = async (
  teacherId: string,
  offeredCourseId: string,
  q: ListCourseResultsQuery,
) => {
  await assertTeacherAssigned(teacherId, offeredCourseId);

  const where: Prisma.StudentCourseResultWhereInput = {
    offeredCourseId,
    ...(q.isFinalized !== undefined ? { isFinalized: q.isFinalized } : {}),
  };

  const [total, data] = await prisma.$transaction([
    prisma.studentCourseResult.count({ where }),
    prisma.studentCourseResult.findMany({
      where,
      include: {
        enrollment: { select: { studentId: true } },
        assessmentMarks: true,
      },
      orderBy: { createdAt: "asc" },
      skip: (q.page - 1) * q.limit,
      take: q.limit,
    }),
  ]);

  return { meta: { page: q.page, limit: q.limit, total }, data };
};

// GET /:offeredCourseId/students/:studentId/result  (teacher)
const getStudentCourseResult = async (
  teacherId: string,
  offeredCourseId: string,
  studentId: string,
) => {
  await assertTeacherAssigned(teacherId, offeredCourseId);

  const result = await prisma.studentCourseResult.findFirst({
    where: { offeredCourseId, enrollment: { studentId } },
    include: { assessmentMarks: true },
  });

  if (!result) {
    throw AppError.notFound("Result not found");
  }

  return result;
};

// GET /:offeredCourseId/my-result  (student – own finalized result only)
const myCourseResult = async (studentId: string, offeredCourseId: string) => {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { id: true },
  });

  if (!student) {
    throw AppError.notFound("Student not found");
  }

  const result = await prisma.studentCourseResult.findFirst({
    where: {
      offeredCourseId,
      isFinalized: true, // students only see published results
      enrollment: { studentId: student.id },
    },
    select: {
      id: true,
      totalMarks: true,
      gradePoint: true,
      letterGrade: true,
      creditsEarned: true,
      finalizedAt: true,
      offeredCourse: {
        select: {
          id: true,
          course: { select: { courseCode: true, title: true } },
        },
      },
    },
  });

  if (!result) {
    throw AppError.notFound("Result not published yet");
  }

  return result;
};

export const CourseResultService = {
  generateCourseResults,
  finalizeCourseResults,
  listCourseResults,
  getStudentCourseResult,
  myCourseResult,
};
