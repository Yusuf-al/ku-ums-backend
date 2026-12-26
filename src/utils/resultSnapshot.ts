import { Prisma } from "../../generated/prisma/client";

/**
 * Freezes course details and the mark breakdown on finalized results. Published
 * results then no longer depend on the course, offered course or assessments.
 */
export const snapshotTermResults = async (
  tx: Prisma.TransactionClient,
  termId: string,
) =>
  tx.$executeRaw`
    UPDATE "student_course_results" r
    SET "courseCode" = c."courseCode",
        "courseTitle" = c."title",
        "courseCredit" = c."credit",
        "assessmentBreakdown" = COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object(
              'id', m."id",
              'componentId', a."id",
              'name', a."name",
              'type', a."type",
              'maxMarks', a."maxMarks",
              'section', a."section",
              'isRequired', a."isRequired",
              'displayOrder', a."displayOrder",
              'marksObtained', m."marksObtained",
              'remarks', m."remarks",
              'evaluatedAt', m."evaluatedAt"
            ) ORDER BY a."displayOrder", a."name"
          )
          FROM "course_assessment_marks" m
          JOIN "course_assessment_components" a ON a."id" = m."assessmentComponentId"
          WHERE m."studentCourseResultId" = r."id"
            AND a."type" NOT IN ('ATTENDANCE', 'FINAL_EXAM')
        ), '[]'::jsonb)
    FROM "offered_courses" o
    JOIN "courses" c ON c."id" = o."courseId"
    WHERE o."id" = r."offeredCourseId"
      AND o."termId" = ${termId}
      AND r."isFinalized"
      AND r."courseCode" IS NULL`;
