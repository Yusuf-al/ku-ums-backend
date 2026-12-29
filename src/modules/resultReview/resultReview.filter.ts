import { createHash } from "crypto";
import { ResultReviewStatus } from "../../../generated/prisma/client";
import {
  IFilterableStudent,
  IReviewFilterOptions,
  IReviewQuery,
  IReviewStatusCounts,
  IReviewStudent,
} from "./resultReview.interface";

/** Ignores case, spaces and dashes, so "urp2111" finds "URP 2111" */
const normalize = (text: string) =>
  text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");

const distinct = (values: (string | null)[]) =>
  [...new Set(values.filter((value): value is string => !!value))].sort(
    (a, b) => a.localeCompare(b, undefined, { numeric: true }),
  );

/** Finalized everywhere and nothing else in the way of an approval */
const isReady = (student: IReviewStudent) =>
  student.reviewStatus !== ResultReviewStatus.APPROVED &&
  !student.blockers.length;

/**
 * Fingerprint of the results a reviewer has on screen. "Approve and submit all"
 * sends it back, so results that changed in the meantime are never approved unseen.
 */
export const getReviewToken = (students: IReviewStudent[]) =>
  createHash("sha256")
    .update(
      JSON.stringify(
        students
          .map((student) => [
            student.enrollmentId,
            student.blockers,
            student.courses.map((course) => [
              course.courseCode,
              course.isFinalized,
              course.finalExamMarks,
              course.attendanceMarks,
              course.totalMarks,
              course.gradePoint,
              course.letterGrade,
            ]),
          ])
          .sort(([a], [b]) => String(a).localeCompare(String(b))),
      ),
    )
    .digest("hex");

/** Only values that really occur, so no filter leads to an empty list by itself */
export const getFilterOptions = (
  students: IFilterableStudent[],
): IReviewFilterOptions => {
  const courses = new Map(
    students.flatMap((s) => s.courses.map((c) => [c.courseCode, c.title])),
  );

  return {
    academicYears: distinct(students.map((s) => s.academicYear)),
    academicTerms: distinct(students.map((s) => s.academicTerm)),
    admissionSessions: distinct(students.map((s) => s.admissionSession)),
    courses: distinct([...courses.keys()]).map((courseCode) => ({
      courseCode,
      title: courses.get(courseCode) ?? "",
    })),
  };
};

/**
 * Everything except the review status, which is applied separately: the status
 * tabs show how many students each of them has within the other filters.
 */
export const filterStudents = <T extends IFilterableStudent>(
  students: T[],
  query: IReviewQuery,
  options: IReviewFilterOptions,
): (T & Pick<IReviewStudent, "matchedCourseCodes">)[] => {
  // A value left over from another term or discipline must not hide everyone
  const known = (value: string | undefined, values: string[]) =>
    value && values.includes(value) ? value : undefined;

  const year = known(query.academicYear, options.academicYears);
  const term = known(query.academicTerm, options.academicTerms);
  const session = known(query.admissionSession, options.admissionSessions);
  const courseCode = known(
    query.courseCode,
    options.courses.map((course) => course.courseCode),
  );
  const keyword = normalize(query.searchTerm ?? "");

  return students.flatMap((student) => {
    if (year && student.academicYear !== year) return [];
    if (term && student.academicTerm !== term) return [];
    if (session && student.admissionSession !== session) return [];

    const found = keyword
      ? student.courses.filter((course) =>
          [
            course.courseCode,
            course.title,
            `${course.courseCode}${course.title}`,
          ].some((text) => normalize(text).includes(keyword)),
        )
      : [];
    const isPersonFound = [student.name, student.studentId].some((text) =>
      normalize(text).includes(keyword),
    );
    if (keyword && !found.length && !isPersonFound) return [];

    const selected = student.courses.filter((c) => c.courseCode === courseCode);
    if (courseCode && !selected.length) return [];

    return [
      {
        ...student,
        matchedCourseCodes: (courseCode ? selected : found).map(
          (course) => course.courseCode,
        ),
      },
    ];
  });
};

export const countByStatus = (
  students: IReviewStudent[],
): IReviewStatusCounts => ({
  ALL: students.length,
  READY: students.filter(isReady).length,
  PENDING: students.filter((s) => s.reviewStatus === "PENDING").length,
  RETURNED: students.filter((s) => s.reviewStatus === "RETURNED").length,
  APPROVED: students.filter((s) => s.reviewStatus === "APPROVED").length,
});

export const filterByStatus = (students: IReviewStudent[], status?: string) => {
  if (status === "READY") return students.filter(isReady);
  if (status && Object.hasOwn(ResultReviewStatus, status)) {
    return students.filter((student) => student.reviewStatus === status);
  }
  return students;
};
