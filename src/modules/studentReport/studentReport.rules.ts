import { AssessmentSection, Prisma } from "../../../generated/prisma/client";
import { WEIGHTS } from "../../utils/resultCalculate";
import {
  calcAttendance,
  calcSectionalAssessment,
  SectionalComponent,
} from "../result/result.service";
import {
  IReportAssessment,
  IReportAttendance,
  IReportCounts,
  IReportCourse,
  IReportStudent,
  ReportLevel,
} from "./studentReport.interface";

// When a student needs attention. Change the limits here.

/** Percent of classes attended. Separate from the marks table, which gives marks from 60% */
const ATTENDANCE_LIMITS = { low: 75, warning: 85 };
/** Percent of the 30 marks. 40% is the pass mark of a course */
const ASSESSMENT_LIMITS = { low: 40, warning: 60 };

const average = (values: number[]) =>
  values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null;

const round2 = (value: number | null) =>
  value === null ? null : Math.round(value * 100) / 100;

const attendanceLevel = (percentage: number): ReportLevel => {
  if (percentage < ATTENDANCE_LIMITS.low) return "LOW";
  return percentage <= ATTENDANCE_LIMITS.warning ? "WARNING" : "GOOD";
};

const assessmentLevel = (marks: number): ReportLevel => {
  const percentage = (marks / WEIGHTS.ASSESSMENT) * 100;
  if (percentage < ASSESSMENT_LIMITS.low) return "LOW";
  return percentage < ASSESSMENT_LIMITS.warning ? "WARNING" : "GOOD";
};

/** `edited`: the mark a teacher entered by hand, which replaces the automatic one */
export const toAttendance = (
  attended: number,
  totalClasses: number,
  edited: number | null,
): IReportAttendance => {
  const { percentage, autoMarks } = calcAttendance(attended, totalClasses);
  const hasClasses = totalClasses > 0;

  return {
    attended,
    totalClasses,
    percentage: hasClasses ? percentage : null,
    marks: edited ?? (hasClasses ? autoMarks : null),
    level: hasClasses ? attendanceLevel(percentage) : null,
  };
};

/**
 * The result counts a section without a mark as 0. During the term that would
 * make every student look weak until Section 2 is held, so a section only counts
 * here once somebody in the course has a mark in it. Whoever missed it gets 0.
 */
export const toAssessment = (
  components: SectionalComponent[],
  markByComponent: Map<string, Prisma.Decimal | null>,
  assessedSections: Set<AssessmentSection>,
): IReportAssessment => {
  const { items, sectionScores } = calcSectionalAssessment(
    components,
    markByComponent,
  );
  const sections = sectionScores.map(
    ({ section, componentId, scaledMarks }) => ({
      section,
      isAssessed: assessedSections.has(section),
      marks: componentId ? scaledMarks : null,
    }),
  );
  const marks = average(
    sections.filter((s) => s.isAssessed).map((s) => s.marks ?? 0),
  );

  return {
    sections,
    marks: round2(marks),
    level: marks === null ? null : assessmentLevel(marks),
    items,
  };
};

const hasLevel = (
  courses: IReportCourse[],
  part: "attendance" | "assessment",
  level: ReportLevel,
) => courses.some((course) => course[part].level === level);

const isLow = (student: IReportStudent, part: "attendance" | "assessment") =>
  hasLevel(student.courses, part, "LOW");

/** One weak course is enough: an average would hide it */
const getStatus = (courses: IReportCourse[]): IReportStudent["status"] => {
  const has = (level: ReportLevel) =>
    hasLevel(courses, "attendance", level) ||
    hasLevel(courses, "assessment", level);

  if (has("LOW")) return "AT_RISK";
  if (has("WARNING")) return "WATCH";
  return has("GOOD") ? "ON_TRACK" : "NO_DATA";
};

/** Everything about the student as a whole, from the courses that are shown */
export const summarize = (
  courses: IReportCourse[],
): Pick<IReportStudent, "courses" | "attendance" | "assessment" | "status"> => {
  const sum = (key: "attended" | "totalClasses") =>
    courses.reduce((total, course) => total + course.attendance[key], 0);
  const marksOf = (part: "attendance" | "assessment") =>
    average(courses.flatMap((course) => course[part].marks ?? []));

  const assessmentMarks = marksOf("assessment");

  return {
    courses,
    attendance: {
      ...toAttendance(sum("attended"), sum("totalClasses"), null),
      marks: round2(marksOf("attendance")),
    },
    assessment: {
      marks: round2(assessmentMarks),
      level: assessmentMarks === null ? null : assessmentLevel(assessmentMarks),
    },
    status: getStatus(courses),
  };
};

/** The tabs. LOW_ATTENDANCE and WEAK_ASSESSMENT together make up AT_RISK */
const TABS: Record<keyof IReportCounts, (student: IReportStudent) => boolean> =
  {
    ALL: () => true,
    AT_RISK: (student) => student.status === "AT_RISK",
    LOW_ATTENDANCE: (student) => isLow(student, "attendance"),
    WEAK_ASSESSMENT: (student) => isLow(student, "assessment"),
    WATCH: (student) => student.status === "WATCH",
    ON_TRACK: (student) => student.status === "ON_TRACK",
    NO_DATA: (student) => student.status === "NO_DATA",
  };

export const countByTab = (students: IReportStudent[]) =>
  Object.fromEntries(
    Object.entries(TABS).map(([tab, matches]) => [
      tab,
      students.filter(matches).length,
    ]),
  ) as IReportCounts;

export const filterByTab = <T extends IReportStudent>(
  students: T[],
  tab?: string,
) =>
  tab && Object.hasOwn(TABS, tab)
    ? students.filter(TABS[tab as keyof IReportCounts])
    : students;

const URGENCY = { AT_RISK: 0, WATCH: 1, ON_TRACK: 2, NO_DATA: 3 };

const countLow = ({ courses }: IReportStudent) =>
  courses.reduce(
    (count, { attendance, assessment }) =>
      count +
      Number(attendance.level === "LOW") +
      Number(assessment.level === "LOW"),
    0,
  );

/** Whoever needs help most comes first */
export const byUrgency = (a: IReportStudent, b: IReportStudent) =>
  URGENCY[a.status] - URGENCY[b.status] ||
  countLow(b) - countLow(a) ||
  a.studentId.localeCompare(b.studentId, undefined, { numeric: true });
