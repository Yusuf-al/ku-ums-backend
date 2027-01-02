import {
  AssessmentType,
  AssignmentStatus,
  UserRole,
} from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import {
  isResultPageType,
  isSectionExempt,
  resolveSection,
  RESULT_PAGE_TYPE_MESSAGE,
} from "../../utils/assessmentSection";
import { lockEnrollments, ON_COURSE_LIST } from "../../utils/termLifecycle";
import { assertInScope, scopeOf } from "../../utils/disciplineScope";
import { markUnfinishedAttempts } from "../attemptQuiz/unfinishedAttempts.service";
import {
  announceNotifications,
  notifyAssessment,
  removeAssessmentNotifications,
} from "../notification/notification.events";
import { IMarkInput, IUpdateCourseAssessment } from "./ca.interface";

/** Teachers of the course, staff of its discipline, and the super admin */
const assertCanReadMarks = async (
  assessmentId: string,
  user: { role: UserRole; tid?: string; disciplineId?: string },
) => {
  const assessment = await prisma.courseAssessmentComponent.findUnique({
    where: { id: assessmentId },
    select: {
      offeredCourse: {
        select: {
          disciplineId: true,
          instructors: { select: { teacherId: true } },
        },
      },
    },
  });
  if (!assessment) throw AppError.notFound("Course assessment is not found");

  const { disciplineId, instructors } = assessment.offeredCourse;
  if (user.role === UserRole.TEACHER) {
    if (!instructors.some((item) => item.teacherId === user.tid)) {
      throw AppError.forbidden("You are not assigned to this offered course");
    }
    return;
  }
  assertInScope(scopeOf(user), disciplineId, "assessments");
};

const getAssessmentData = async (assessmentId: string) => {
  await markUnfinishedAttempts({ quiz: { assessmentId } });

  const assessment = await prisma.courseAssessmentComponent.findUnique({
    where: { id: assessmentId },
    include: {
      quiz: true,

      offeredCourse: {
        select: {
          id: true,

          course: { select: { title: true, courseCode: true, credit: true } },
          studentRegistrations: {
            where: ON_COURSE_LIST,
            select: {
              registration: {
                select: {
                  student: {
                    select: {
                      id: true,
                      user: {
                        select: {
                          id: true,
                          uid: true,
                          name: true,
                          profileImage: true,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!assessment) throw AppError.notFound("Course assessment is not found");

  const { offeredCourse, ...assessmentData } = assessment;
  const { studentRegistrations, ...offeredCourseData } = offeredCourse;

  // Results/marks that already exist (may be empty early in the semester)
  const existing = await prisma.studentCourseResult.findMany({
    where: { offeredCourseId: offeredCourse.id },
    select: {
      id: true,
      isFinalized: true,
      enrollment: { select: { studentId: true } },
      assessmentMarks: {
        where: { assessmentComponentId: assessmentId },
        select: {
          id: true,
          marksObtained: true,
          remarks: true,
          evaluatedAt: true,
        },
      },
    },
  });

  const resultByStudent = new Map(
    existing.map((r) => [r.enrollment.studentId, r]),
  );

  // IN_PROGRESS counts only without a submitted attempt
  const attempts = assessment.quiz
    ? await prisma.quizAttempt.findMany({
        where: { quizId: assessment.quiz.id },
        select: { studentId: true, status: true },
      })
    : [];
  const quizStatus = new Map<string, string>();
  for (const { studentId, status } of attempts) {
    if (quizStatus.get(studentId) !== "SUBMITTED") {
      quizStatus.set(studentId, status);
    }
  }

  // dedupe students and merge in existing results/marks
  const studentMap = new Map<string, any>();
  for (const sr of studentRegistrations) {
    const student = sr.registration.student;
    if (studentMap.has(student.id)) continue;

    const result = resultByStudent.get(student.id);
    const mark = result?.assessmentMarks[0];

    studentMap.set(student.id, {
      studentId: student.id,
      userId: student.user.id,
      uid: student.user.uid,
      name: student.user.name,
      profileImage: student.user.profileImage,
      studentCourseResultId: result?.id ?? null,
      isFinalized: result?.isFinalized ?? false,
      markId: mark?.id ?? null,
      marksObtained:
        mark?.marksObtained != null ? Number(mark.marksObtained) : null,
      remarks: mark?.remarks ?? null,
      evaluatedAt: mark?.evaluatedAt ?? null,
      quizAttemptStatus: quizStatus.get(student.id) ?? null,
    });
  }

  const students = Array.from(studentMap.values()).sort((a, b) =>
    String(a.uid).localeCompare(String(b.uid)),
  );

  return {
    assessment: {
      ...assessmentData,
      maxMarks: Number(assessmentData.maxMarks),
    },
    offeredCourse: offeredCourseData,
    students,
  };
};

/** Finalized results are calculated from the assessments, so these are frozen */
const assertNotFinalized = async (offeredCourseId: string) => {
  const finalized = await prisma.studentCourseResult.count({
    where: { offeredCourseId, isFinalized: true },
  });
  if (finalized > 0) {
    throw AppError.conflict(
      "Results of this course are already finalized, so its assessments cannot change",
    );
  }
};

const updateAssessmentData = async (
  assessmentId: string,
  payload: IUpdateCourseAssessment,
  teacherId: string,
) => {
  const assessment = await prisma.courseAssessmentComponent.findUnique({
    where: { id: assessmentId },
    select: {
      id: true,
      createdById: true,
      offeredCourseId: true,
      name: true,
      type: true,
      section: true,
      maxMarks: true,
      isRequired: true,
      status: true,
    },
  });

  if (!assessment) {
    throw AppError.notFound("Course assessment is not found");
  }

  // Only the creator can update this assessment.
  if (assessment.createdById !== teacherId) {
    throw AppError.forbidden(
      "You are not authorized to update this assessment",
    );
  }

  // Validate the type/section pair as it will be after this update. Switching to
  // an exempt type drops the old section unless the client sent one explicitly.
  const nextType = payload.type ?? assessment.type;
  if (isResultPageType(nextType) && nextType !== assessment.type) {
    throw AppError.badRequest(RESULT_PAGE_TYPE_MESSAGE);
  }
  const currentSection = isSectionExempt(nextType) ? null : assessment.section;
  const section = resolveSection(
    nextType,
    payload.section === undefined ? currentSection : payload.section,
  );

  // Name, status and order can still change; these three would change the marks
  if (
    nextType !== assessment.type ||
    section !== assessment.section ||
    (payload.maxMarks !== undefined &&
      !assessment.maxMarks.eq(payload.maxMarks))
  ) {
    await assertNotFinalized(assessment.offeredCourseId);
  }

  const notified: string[] = [];
  const updatedAssessment = await prisma.$transaction(
    async (tx) => {
      const updated = await tx.courseAssessmentComponent.update({
        where: { id: assessmentId },
        data: {
          name: payload.name,
          type: payload.type as AssessmentType,
          maxMarks: payload.maxMarks,
          section,
          isRequired: payload.isRequired,
          displayOrder: payload.displayOrder,
          status: payload.status as AssignmentStatus,
        },
      });

      // Saving without a change, or a new display order, is no news for students
      const isChanged =
        updated.name !== assessment.name ||
        updated.type !== assessment.type ||
        updated.section !== assessment.section ||
        updated.isRequired !== assessment.isRequired ||
        updated.status !== assessment.status ||
        !updated.maxMarks.eq(assessment.maxMarks);
      if (isChanged) {
        notified.push(...(await notifyAssessment(tx, updated, "UPDATED")));
      }
      return updated;
    },
    { maxWait: 10_000, timeout: 20_000 },
  );

  await announceNotifications(notified);
  return updatedAssessment;
};

const inputCourseAseesmentMarks = async (
  assessmentId: string,
  items: IMarkInput[],
  teacherId: string,
) => {
  const assessment = await prisma.courseAssessmentComponent.findUnique({
    where: { id: assessmentId },
    select: {
      id: true,
      type: true,
      maxMarks: true,
      offeredCourseId: true,
      offeredCourse: {
        select: {
          termId: true, // adjust if termId lives elsewhere
          instructors: { where: { teacherId }, select: { id: true } },
        },
      },
    },
  });
  if (!assessment) throw AppError.notFound("Course assessment is not found");
  if (!assessment.offeredCourse.instructors.length) {
    throw AppError.forbidden("You are not assigned to this offered course");
  }
  if (isResultPageType(assessment.type)) {
    throw AppError.badRequest(RESULT_PAGE_TYPE_MESSAGE);
  }

  const maxMarks = Number(assessment.maxMarks);
  if (
    items.some((m) => m.marksObtained != null && m.marksObtained > maxMarks)
  ) {
    throw AppError.badRequest(`Marks cannot exceed the maximum of ${maxMarks}`);
  }

  // every student must be registered in this offered course
  const studentIds = items.map((i) => i.studentId);
  const registered = await prisma.offeredCourse.findUnique({
    where: { id: assessment.offeredCourseId },
    select: {
      studentRegistrations: {
        where: {
          registration: {
            ...ON_COURSE_LIST.registration,
            studentId: { in: studentIds },
          },
        },
        select: { registration: { select: { studentId: true } } },
      },
    },
  });
  const registeredIds = new Set(
    registered?.studentRegistrations.map((r) => r.registration.studentId),
  );
  if (studentIds.some((id) => !registeredIds.has(id))) {
    throw AppError.badRequest("Some students are not enrolled in this course");
  }

  const now = new Date();

  await prisma.$transaction(
    async (tx) => {
      // Same lock as finalizing and reviewing, so marks cannot slip in afterwards
      const enrollments = await tx.studentTermEnrollment.findMany({
        where: {
          termId: assessment.offeredCourse.termId,
          studentId: { in: studentIds },
        },
        select: { id: true },
      });
      await lockEnrollments(
        tx,
        enrollments.map((e) => e.id),
      );

      for (const item of items) {
        // 1. the student's term enrollment must exist
        const enrollment = await tx.studentTermEnrollment.findUnique({
          where: {
            studentId_termId: {
              studentId: item.studentId,
              termId: assessment.offeredCourse.termId,
            },
          },
          select: { id: true },
        });
        if (!enrollment) {
          throw AppError.badRequest("Student has no enrollment for this term");
        }

        // 2. find or create the course result row
        const result = await tx.studentCourseResult.upsert({
          where: {
            enrollmentId_offeredCourseId: {
              enrollmentId: enrollment.id,
              offeredCourseId: assessment.offeredCourseId,
            },
          },
          create: {
            enrollmentId: enrollment.id,
            offeredCourseId: assessment.offeredCourseId,
          },
          update: {},
          select: { id: true, isFinalized: true },
        });

        if (result.isFinalized) {
          throw AppError.badRequest(
            "Result is finalized and cannot be changed",
          );
        }

        // 3. upsert the mark
        await tx.courseAssessmentMark.upsert({
          where: {
            studentCourseResultId_assessmentComponentId: {
              studentCourseResultId: result.id,
              assessmentComponentId: assessmentId,
            },
          },
          create: {
            studentCourseResultId: result.id,
            assessmentComponentId: assessmentId,
            marksObtained: item.marksObtained ?? null,
            remarks: item.remarks ?? null,
            evaluatedAt: item.marksObtained != null ? now : null,
          },
          update: {
            ...(item.marksObtained !== undefined && {
              marksObtained: item.marksObtained,
              evaluatedAt: item.marksObtained !== null ? now : null,
            }),
            ...(item.remarks !== undefined && { remarks: item.remarks }),
          },
        });
      }
    },
    { timeout: 20000 }, // bulk saves can exceed the 5s default
  );

  return getAssessmentData(assessmentId);
};

const getTeacherCreatedAssignments = async (userId: string) => {
  const teacher = await prisma.teacher.findFirst({
    where: {
      userId,
    },
    select: {
      id: true,
    },
  });

  if (!teacher) {
    throw AppError.notFound("Teacher not found");
  }

  const assessments = await prisma.courseAssessmentComponent.findMany({
    where: {
      offeredCourse: {
        instructorIds: {
          has: teacher.id,
        },
      },
    },
    select: {
      id: true,
      name: true,
      type: true,
      section: true,
      maxMarks: true,
      status: true,

      offeredCourseId: true,
      offeredCourse: {
        select: {
          disciplineId: true,
          discipline: {
            select: {
              name: true,
              code: true,
            },
          },
          academicTerm: true,
          academicYear: true,
          courseId: true,
          course: {
            select: {
              title: true,
              courseCode: true,
            },
          },
        },
      },
    },
  });

  return assessments;
};

const deleteAssessment = async (assessmentId: string, userId: string) => {
  const assessment = await prisma.courseAssessmentComponent.findUnique({
    where: { id: assessmentId },
    select: {
      id: true,
      createdById: true,
      offeredCourseId: true,
    },
  });

  if (!assessment) {
    throw AppError.notFound("Course assessment is not found");
  }

  // Only the creator can delete this assessment.
  if (assessment.createdById !== userId) {
    throw AppError.forbidden(
      "You are not authorized to delete this assessment",
    );
  }

  await assertNotFinalized(assessment.offeredCourseId);

  await prisma.$transaction(async (tx) => {
    // The quiz goes with it, but never the answers of students
    const attempts = await tx.quizAttempt.count({
      where: { quiz: { assessmentId } },
    });
    if (attempts) {
      throw AppError.conflict(
        "Students have already taken this quiz, so the assessment cannot be deleted",
      );
    }
    await tx.quiz.deleteMany({ where: { assessmentId } });

    // Remove marks belonging to this assessment first.
    await tx.courseAssessmentMark.deleteMany({
      where: {
        assessmentComponentId: assessmentId,
      },
    });

    await removeAssessmentNotifications(tx, assessmentId);

    // Remove the assessment.
    await tx.courseAssessmentComponent.delete({
      where: {
        id: assessmentId,
      },
    });
  });

  return {
    message: "Course assessment deleted successfully",
  };
};

export const CAServices = {
  assertCanReadMarks,
  getAssessmentData,
  updateAssessmentData,
  inputCourseAseesmentMarks,
  getTeacherCreatedAssignments,
  deleteAssessment,
};
