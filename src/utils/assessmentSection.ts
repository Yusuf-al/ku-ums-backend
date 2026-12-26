import {
  AssessmentSection,
  AssessmentType,
} from "../../generated/prisma/client";
import { z } from "zod";
import AppError from "../errors/AppError";

/** These types never belong to a section; every other type must have one. */
export const SECTION_EXEMPT_TYPES: ReadonlyArray<AssessmentType> = [
  AssessmentType.ATTENDANCE,
  AssessmentType.MIDTERM,
  AssessmentType.FINAL_EXAM,
];

/**
 * Marks of these are kept on StudentCourseResult and entered on the Create Result
 * page. No assessment can be created for them; older ones are not used anymore.
 */
export const RESULT_PAGE_TYPES: ReadonlyArray<AssessmentType> = [
  AssessmentType.ATTENDANCE,
  AssessmentType.FINAL_EXAM,
];

export const isResultPageType = (type: AssessmentType) =>
  RESULT_PAGE_TYPES.includes(type);

export const RESULT_PAGE_TYPE_MESSAGE =
  "Attendance and final exam marks are entered on the Create Result page, not as an assessment";

export const isSectionExempt = (type: AssessmentType) =>
  SECTION_EXEMPT_TYPES.includes(type);

export const SECTION_LABELS: Record<AssessmentSection, string> = {
  SECTION_1: "Section 1",
  SECTION_2: "Section 2",
};

/** One section at most: anything else, such as a list of both, is rejected. */
export const sectionSchema = z
  .enum(AssessmentSection, "Select either Section 1 or Section 2")
  .nullable()
  .optional();

/** Returns the section to store for a type, or throws when the pair is invalid. */
export const resolveSection = (
  type: AssessmentType,
  section: AssessmentSection | null | undefined,
): AssessmentSection | null => {
  if (isSectionExempt(type)) {
    if (section) {
      throw AppError.badRequest(`${type} assessments cannot have a section`);
    }
    return null;
  }

  if (!section) {
    throw AppError.badRequest(
      "Select Section 1 or Section 2 for this assessment",
    );
  }

  return section;
};
