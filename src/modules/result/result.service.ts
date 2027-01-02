// courseResult.service.ts

import {
  AssessmentSection,
  AssessmentType,
  AttendanceStatus,
  Prisma,
  ResultReviewStatus,
} from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { markUnfinishedAttempts } from "../attemptQuiz/unfinishedAttempts.service";
import {
  isResultPageType,
  isSectionExempt,
  SECTION_LABELS,
} from "../../utils/assessmentSection";
import {
  calculateAttendanceMarks,
  FINALIZE_BLOCKERS,
  GRADE_SCALE,
  PASS_MIN_GRADE_POINT,
  RESULT_FLAGS,
  WEIGHTS,
} from "../../utils/resultCalculate";
import {
  ACTIVE_REGISTRATION_STATUSES,
  assertTermAllows,
  lockEnrollments,
  lockTerm,
} from "../../utils/termLifecycle";
import {
  announceNotifications,
  notifyResultsFinalized,
} from "../notification/notification.events";
import {
  IAssessmentItem,
  IAttendanceBreakdown,
  IComputedCourseResult,
  IFinalizeCourseResultInput,
  IGenerateCourseResultInput,
  IGenerateCourseResultSummary,
  ISectionScore,
  IStudentMarkInput,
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

/** Automatic attendance mark (out of 10) from the attendance percentage. */
export const calcAttendance = (attended: number, counted: number) => {
  if (counted === 0)
    return { totalCounted: 0, attended: 0, percentage: 0, autoMarks: 0 };

  const pct = D(attended).mul(100).div(counted); // unrounded – used for brackets

  return {
    totalCounted: counted,
    attended,
    percentage: round2(pct).toNumber(),
    autoMarks: calculateAttendanceMarks(pct.toNumber()),
  };
};

export const calcGrade = (total: Prisma.Decimal) => {
  const g =
    GRADE_SCALE.find((s) => total.gte(s.min)) ??
    GRADE_SCALE[GRADE_SCALE.length - 1];
  return { letterGrade: g!.letter, gradePoint: g!.point };
};

/** Scales a raw mark to `outOf`, keeping it within 0..outOf. */
export const scaleMarks = (
  obtained: DecimalInput,
  max: DecimalInput,
  outOf: number,
): Prisma.Decimal => {
  if (D(max).lte(0)) return D(0);
  const capped = Prisma.Decimal.min(Prisma.Decimal.max(D(obtained), 0), max);
  return capped.mul(outOf).div(max); // multiply first so 20/30 of 30 stays exact
};

export type SectionalComponent = {
  id: string;
  name: string;
  type: AssessmentType;
  section: AssessmentSection | null;
  maxMarks: DecimalInput;
  displayOrder: number;
};

/**
 * Assessment slot (30 marks): every raw mark is scaled to 30, the best scaled
 * mark of each section is taken and the two are averaged. A section without a
 * mark counts as 0. Ties go to the lower displayOrder, then the name, which only
 * affects the item shown as selected and never the marks.
 */
export const calcSectionalAssessment = (
  components: SectionalComponent[],
  markByComponent: Map<string, DecimalInput | null>,
) => {
  const scored = [...components]
    .sort(
      (a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name),
    )
    .map((component) => {
      const raw = markByComponent.get(component.id) ?? null;
      return {
        component,
        raw,
        scaled:
          raw === null
            ? D(0)
            : scaleMarks(raw, component.maxMarks, WEIGHTS.ASSESSMENT),
      };
    });

  const best = Object.values(AssessmentSection).map((section) => ({
    section,
    top: scored
      .filter((s) => s.component.section === section && s.raw !== null)
      .reduce<
        (typeof scored)[number] | null
      >((top, s) => (!top || s.scaled.gt(top.scaled) ? s : top), null),
  }));

  const selectedIds = new Set(best.map((b) => b.top?.component.id));

  const items: IAssessmentItem[] = scored.map(({ component, raw, scaled }) => ({
    componentId: component.id,
    name: component.name,
    type: component.type,
    section: component.section,
    obtained: raw === null ? null : D(raw).toNumber(),
    maxMarks: D(component.maxMarks).toNumber(),
    scaledMarks: round2(scaled).toNumber(),
    selected: selectedIds.has(component.id),
  }));

  const sectionScores: ISectionScore[] = best.map(({ section, top }) => ({
    section,
    componentId: top?.component.id ?? null,
    scaledMarks: round2(top?.scaled ?? D(0)).toNumber(),
  }));

  // unrounded: only the final total is rounded
  const marks = best
    .reduce((sum, b) => sum.add(b.top?.scaled ?? 0), D(0))
    .div(best.length);

  return { marks, items, sectionScores };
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
  attendanceOverrides: IStudentMarkInput[] = [],
  finalExamInputs: IStudentMarkInput[] = [],
  isWrite = false,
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
      registration: {
        status: { in: ACTIVE_REGISTRATION_STATUSES },
        ...(studentIds && { studentId: { in: studentIds } }),
      },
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

  // From here on nobody else can change these students' marks or reviews
  if (isWrite) {
    await lockEnrollments(
      tx,
      enrollments.map((e) => e.id),
    );
  }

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
    select: {
      id: true,
      name: true,
      type: true,
      section: true,
      maxMarks: true,
      displayOrder: true,
      quiz: { select: { questions: { select: { marks: true } } } },
    },
  });

  const sectionalComps = components.filter((c) => !isSectionExempt(c.type));
  const unassigned = sectionalComps.filter((c) => !c.section);

  // Set-up problems, reported once for the course instead of on every student
  const courseWarnings: string[] = [];
  const unused = components.filter((c) => isResultPageType(c.type));
  if (unused.length)
    courseWarnings.push(
      `Not used in the result: ${unused.map((c) => c.name).join(", ")}. Attendance and final exam marks are entered on this page, so these old assessments can be deleted`,
    );
  if (unassigned.length)
    courseWarnings.push(
      `No section set for: ${unassigned.map((c) => c.name).join(", ")}. Set Section 1 or 2 before finalizing`,
    );
  for (const section of Object.values(AssessmentSection)) {
    if (!sectionalComps.some((c) => c.section === section))
      courseWarnings.push(
        `${SECTION_LABELS[section]} has no assessment and counts as 0 for every student`,
      );
  }
  if (components.some((c) => c.type === AssessmentType.MIDTERM))
    courseWarnings.push("Midterm marks are not part of the result");
  // Quiz marks are stored as the raw sum of question marks
  for (const c of sectionalComps) {
    if (!c.quiz?.questions.length) continue;
    const quizTotal = c.quiz.questions.reduce(
      (sum, q) => sum.add(D(q.marks as DecimalInput)),
      D(0),
    );
    if (!quizTotal.eq(D(c.maxMarks as DecimalInput)))
      courseWarnings.push(
        `"${c.name}": quiz questions total ${quizTotal} but the assessment's max marks is ${c.maxMarks}, so scores are scaled against ${c.maxMarks}`,
      );
  }

  const existing = await tx.studentCourseResult.findMany({
    where: {
      offeredCourseId,
      enrollment: { studentId: { in: studentsToProcess } },
    },
    select: {
      id: true,
      isFinalized: true,
      totalMarks: true,
      gradePoint: true,
      letterGrade: true,
      creditsEarned: true,
      finalExamMarks: true,
      autoAttendanceMarks: true,
      attendanceMarksOverride: true,
      attendanceOverriddenById: true,
      attendanceOverriddenAt: true,
      returnRemarks: true,
      enrollment: {
        select: {
          studentId: true,
          reviewStatus: true,
          resultPublishedAt: true,
        },
      },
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

  // Teacher edits sent with this request, and who made the saved ones
  const editByStudent = new Map(
    attendanceOverrides.map((o) => [o.studentId, o.marks]),
  );
  const finalByStudent = new Map(
    finalExamInputs.map((f) => [f.studentId, f.marks]),
  );
  const processedIds = new Set(studentsToProcess);
  if (
    [...attendanceOverrides, ...finalExamInputs].some(
      (o) => !processedIds.has(o.studentId),
    )
  ) {
    throw AppError.badRequest(
      "Marks were sent for a student who is not part of this result",
    );
  }

  const editorIds = existing.flatMap((r) => r.attendanceOverriddenById ?? []);
  const editors = await tx.teacher.findMany({
    where: { id: { in: editorIds } },
    select: { id: true, user: { select: { name: true } } },
  });
  const editorName = new Map(editors.map((t) => [t.id, t.user.name]));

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
      const savedFinal =
        prev?.finalExamMarks == null ? null : Number(prev.finalExamMarks);
      const typedFinal = finalByStudent.get(studentId);
      const finalExamMarks = typedFinal === undefined ? savedFinal : typedFinal;
      if (finalExamMarks === null)
        warnings.push(
          "Final exam mark not entered",
          RESULT_FLAGS.MISSING_FINAL_EXAM,
        );

      // Attendance -> 10
      const a = attMap.get(studentId) ?? { attended: 0, counted: 0 };
      const auto = calcAttendance(a.attended, a.counted);
      const savedOverride =
        prev?.attendanceMarksOverride == null
          ? null
          : Number(prev.attendanceMarksOverride);
      const edit = editByStudent.get(studentId);
      const overrideMarks = edit === undefined ? savedOverride : edit;
      const isSaved = overrideMarks !== null && overrideMarks === savedOverride;

      const attendance: IAttendanceBreakdown = {
        ...auto,
        overrideMarks,
        marks: overrideMarks ?? auto.autoMarks,
        overriddenBy: isSaved
          ? (editorName.get(prev?.attendanceOverriddenById ?? "") ?? null)
          : null,
        overriddenAt: isSaved ? (prev?.attendanceOverriddenAt ?? null) : null,
      };
      if (a.counted === 0 && overrideMarks === null)
        warnings.push("No marked attendance sessions; attendance marks = 0");

      // Assessments -> average of the best score of each section -> 30
      const {
        marks: assessmentMarks,
        items: assessments,
        sectionScores,
      } = calcSectionalAssessment(sectionalComps, markByComp);

      for (const { section, componentId } of sectionScores) {
        if (componentId) continue;
        warnings.push(`No mark in ${SECTION_LABELS[section]}; it counts as 0`);
      }
      if (sectionScores.some((s) => !s.componentId))
        warnings.push(RESULT_FLAGS.MISSING_SECTION_MARK);
      if (unassigned.length) warnings.push(RESULT_FLAGS.UNASSIGNED_SECTION);

      // maxMarks may have been lowered after marks were entered
      for (const c of sectionalComps) {
        const raw = markByComp.get(c.id);
        if (
          raw != null &&
          c.section &&
          D(raw).gt(D(c.maxMarks as DecimalInput))
        )
          warnings.push(`${c.name} mark exceeds max marks; capped`);
      }

      // Total
      const total = round2(
        D(finalExamMarks ?? 0)
          .add(attendance.marks)
          .add(assessmentMarks),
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
        finalExamMarks,
        attendance,
        assessmentMarks: round2(assessmentMarks).toNumber(),
        sectionScores,
        assessments,
        totalMarks: total.toNumber(),
        letterGrade,
        gradePoint,
        creditsEarned: creditsEarned.toNumber(),
        isFinalized: false,
        returnRemarks: prev?.returnRemarks ?? null,
        warnings,
      };
    },
  );

  const offeredCourse = {
    id: offered.id,
    courseCode: offered.course.courseCode,
    courseTitle: offered.course.title,
    termName: offered.term.name,
    credit: credit.toNumber(),
  };

  computed.sort((a, b) => a.studentUID.localeCompare(b.studentUID));

  return {
    computed,
    existingByStudent,
    skippedNoEnrollment,
    offeredCourse,
    courseWarnings,
  };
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
    attendanceOverrides,
    finalExamMarks,
  } = input;

  const notMarked = await markUnfinishedAttempts({
    quiz: { assessment: { offeredCourseId } },
  });
  if (notMarked && finalize) {
    throw AppError.conflict(
      `${notMarked} unfinished quiz attempts could not be marked. Please try again`,
    );
  }

  const notified: string[] = [];
  const summary = await prisma.$transaction(
    async (tx) => {
      // Approved results cannot be overwritten, and a completed term has no course
      if (!dryRun) {
        const offered = await tx.offeredCourse.findUnique({
          where: { id: offeredCourseId },
          select: { termId: true },
        });
        if (!offered) throw AppError.notFound("Offered course not found");

        const term = await lockTerm(tx, offered.termId, "SHARE");
        if (finalize) assertTermAllows(term, "RESULTS");
      }

      const {
        computed,
        existingByStudent,
        skippedNoEnrollment,
        offeredCourse,
        courseWarnings,
      } = await loadAndCompute(
        tx,
        offeredCourseId,
        studentIds,
        attendanceOverrides,
        finalExamMarks,
        !dryRun,
      );

      // Finalized results stay as they are, unless the teacher overwrites them
      // before staff approved the student
      const isLocked = (studentId: string) => {
        const prev = existingByStudent.get(studentId);
        if (!prev?.isFinalized) return false;
        return (
          !overwriteFinalized ||
          prev.enrollment.reviewStatus === ResultReviewStatus.APPROVED ||
          !!prev.enrollment.resultPublishedAt
        );
      };

      if (
        [...(attendanceOverrides ?? []), ...(finalExamMarks ?? [])].some((o) =>
          isLocked(o.studentId),
        )
      ) {
        throw AppError.badRequest("Result is finalized and cannot be changed");
      }

      const skippedFinalized: string[] = [];
      let persisted = 0;
      let finalized = 0;
      const now = new Date();

      for (const r of computed) {
        const prev = existingByStudent.get(r.studentId);

        // Already finalized: keep stored result, but keep the student visible in the response
        if (prev && isLocked(r.studentId)) {
          skippedFinalized.push(r.studentId);
          r.isFinalized = true;
          r.warnings.push(RESULT_FLAGS.ALREADY_FINALIZED);

          // Show the recorded result, not today's recalculation of it
          if (prev.autoAttendanceMarks !== null) {
            r.attendance.autoMarks = Number(prev.autoAttendanceMarks);
            r.attendance.marks =
              r.attendance.overrideMarks ?? r.attendance.autoMarks;
          }
          const recordedTotal = Number(prev.totalMarks ?? 0);
          if (recordedTotal !== r.totalMarks)
            r.warnings.unshift(
              `Finalized at ${recordedTotal}; current marks and rules give ${r.totalMarks}`,
            );
          r.totalMarks = recordedTotal;
          r.gradePoint = Number(prev.gradePoint ?? 0);
          r.letterGrade = prev.letterGrade ?? r.letterGrade;
          r.creditsEarned = Number(prev.creditsEarned ?? 0);
          continue;
        }

        const canFinalize =
          finalize && !r.warnings.some((w) => FINALIZE_BLOCKERS.includes(w));
        if (finalize && !canFinalize)
          r.warnings.push(
            r.warnings.includes(RESULT_FLAGS.MISSING_FINAL_EXAM)
              ? "Not finalized: final exam mark missing"
              : "Not finalized: some assessments have no section",
          );
        r.isFinalized = canFinalize;

        if (dryRun) continue;

        // Who and when only change together with the override itself
        const { autoMarks, overrideMarks } = r.attendance;
        const savedOverride = prev?.attendanceMarksOverride ?? null;
        const overrideChanged =
          overrideMarks === null
            ? savedOverride !== null
            : savedOverride === null || !savedOverride.eq(overrideMarks);

        const data = {
          finalExamMarks: r.finalExamMarks,
          autoAttendanceMarks: autoMarks,
          ...(overrideChanged && {
            attendanceMarksOverride: overrideMarks,
            attendanceOverriddenById: overrideMarks === null ? null : teacherId,
            attendanceOverriddenAt: overrideMarks === null ? null : now,
          }),
          totalMarks: r.totalMarks,
          gradePoint: r.gradePoint,
          letterGrade: r.letterGrade,
          creditsEarned: r.creditsEarned,
          isFinalized: canFinalize,
          finalizedAt: canFinalize ? now : null,
          ...(canFinalize && { returnRemarks: null }),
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

      if (finalized) {
        notified.push(...(await notifyResultsFinalized(tx, offeredCourseId)));
      }

      return {
        offeredCourseId,
        offeredCourse,
        grading: {
          scale: GRADE_SCALE,
          passMinGradePoint: PASS_MIN_GRADE_POINT,
        },
        dryRun,
        processed: computed.length,
        persisted,
        finalized,
        skippedFinalized,
        skippedNoEnrollment,
        courseWarnings,
        results: computed,
      };
    },
    { timeout: 60_000, maxWait: 10_000 },
  );

  await announceNotifications(notified);
  return summary;
};

// POST /:offeredCourseId/results/finalize  (teacher)
const finalizeCourseResults = async (
  teacherId: string,
  offeredCourseId: string,
  input: IFinalizeCourseResultInput,
) => {
  // Recalculate first: a stored draft may predate the latest marks, sections or
  // grading rule, and the same blockers have to apply here.
  const { finalized } = await generateCourseResults(
    teacherId,
    offeredCourseId,
    { studentIds: input.studentIds, finalize: true },
  );

  return { offeredCourseId, finalized };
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
      isFinalized: true,
      // students only see results the super admin has published
      enrollment: { studentId: student.id, resultPublishedAt: { not: null } },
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
