import {
  AcademicTerm,
  Announcement,
  AnnouncementApproval,
  CourseAssessmentComponent,
  NotificationType,
  Prisma,
  TermRegistrationStatus,
} from "../../../generated/prisma/client";
import { emitToUsers } from "../../socket/socket.emitter";
import { EXAM_TIME_ZONE } from "../../utils/examSchedule.constant";
import {
  INotifyStudent,
  StudentAlertTopic,
} from "../studentReport/studentReport.interface";
import { INotificationContent } from "./notification.interface";
import { pushNotifications } from "./notification.push";
import {
  announcementApprovers,
  announcementAudience,
  disciplineStaff,
  enrolledStudents,
  otherTeachers,
  studentsToRegister,
  studentsWithPublishedResults,
  superAdmins,
  usersOfStudents,
} from "./notification.recipients";

// What is sent, and when. Each function runs inside the transaction of the event
// itself: if the event is rolled back, nobody is notified of it. They return the
// user ids, for announceNotifications() after the commit.

type Tx = Prisma.TransactionClient;
const Type = NotificationType;

/**
 * Tells open browsers to refetch, and sends the new ones to the phones. Only after
 * the commit, never inside it. Await it: Vercel can pause the server as soon as the
 * response is sent. It never fails.
 */
export const announceNotifications = async (userIds: string[]) => {
  const ids = [...new Set(userIds)];
  if (!ids.length) return;
  await Promise.all([
    emitToUsers(ids, "notification:changed"),
    pushNotifications(ids),
  ]);
};

/** By character, so that an emoji at the limit is not cut in half */
const clip = (text: string, max: number) => {
  const characters = [...text];
  return characters.length > max
    ? `${characters.slice(0, max - 1).join("")}…`
    : text;
};

/**
 * One statement for any number of recipients. An unread notification about the
 * same thing is replaced: five edits of an assessment are one new notification.
 * `replaces`: the types that this one makes out of date.
 * The time comes from here, as in every other table: Prisma reads the database's
 * own now() hours off when Postgres does not run in UTC.
 */
const notify = async (
  tx: Tx,
  recipients: string[],
  { type, title, message, link, entityId }: INotificationContent,
  replaces: NotificationType[] = [type],
) => {
  const userIds = [...new Set(recipients)];
  if (!userIds.length) return [];

  if (replaces.length) {
    await tx.$executeRaw`
      DELETE FROM "notifications"
      WHERE "entityId" = ${entityId}
        AND "type" = ANY(${replaces}::"NotificationType"[])
        AND "isRead" = false
        AND "userId" = ANY(${userIds})`;
  }
  await tx.$executeRaw`
    INSERT INTO "notifications"
      ("id", "userId", "type", "title", "message", "link", "entityId", "createdAt")
    SELECT gen_random_uuid()::text, u."id", ${type}::"NotificationType",
      ${clip(title, 200)}, ${clip(message, 500)}, ${link}, ${entityId}, ${new Date()}
    FROM unnest(${userIds}::text[]) AS u("id")`;

  return userIds;
};

/** Nothing is left to do, e.g. another super admin already decided */
const settle = async (tx: Tx, entityId: string, type: NotificationType) => {
  const settled = await tx.notification.updateManyAndReturn({
    where: { entityId, type, isRead: false },
    data: { isRead: true },
    select: { userId: true },
  });
  return settled.map(({ userId }) => userId);
};

// ---------- Announcements ----------

export const notifyApprovalNeeded = async (
  tx: Tx,
  announcement: Pick<Announcement, "id" | "title" | "authorId">,
  step: Pick<AnnouncementApproval, "level" | "disciplineId" | "schoolId">,
) =>
  notify(tx, await announcementApprovers(tx, step, announcement.authorId), {
    type: Type.ANNOUNCEMENT_APPROVAL_NEEDED,
    title: "Announcement needs your approval",
    message: announcement.title,
    link: `/announcements?tab=approvals&id=${announcement.id}`,
    entityId: announcement.id,
  });

export const settleApproval = (tx: Tx, announcementId: string) =>
  settle(tx, announcementId, Type.ANNOUNCEMENT_APPROVAL_NEEDED);

/** Resubmitted: the author has dealt with the rejection */
export const settleRejection = (tx: Tx, announcementId: string) =>
  settle(tx, announcementId, Type.ANNOUNCEMENT_REJECTED);

export const notifyAnnouncementDecided = (
  tx: Tx,
  { id, title, authorId }: Pick<Announcement, "id" | "title" | "authorId">,
  isApproved: boolean,
  remarks?: string,
) =>
  notify(tx, [authorId], {
    type: isApproved ? Type.ANNOUNCEMENT_APPROVED : Type.ANNOUNCEMENT_REJECTED,
    title: isApproved
      ? "Your announcement was approved and published"
      : "Your announcement was rejected",
    message: !isApproved && remarks ? `${title}: ${remarks}` : title,
    link: `/announcements?tab=mine&id=${id}`,
    entityId: id,
  });

/** `except`: the author, and whoever just approved it, have already read it */
export const notifyAnnouncementPublished = async (
  tx: Tx,
  announcement: Pick<
    Announcement,
    | "id"
    | "title"
    | "excerpt"
    | "scope"
    | "admissionSession"
    | "disciplineId"
    | "schoolId"
  >,
  except: string[],
) => {
  const audience = await announcementAudience(tx, announcement);

  return notify(
    tx,
    audience.filter((id) => !except.includes(id)),
    {
      type: Type.ANNOUNCEMENT_PUBLISHED,
      title: announcement.title,
      message: announcement.excerpt || "Open the announcement to see its files",
      link: `/announcements?id=${announcement.id}`,
      entityId: announcement.id,
    },
  );
};

/** Withdrawn: it leaves the bells the same way it leaves every feed */
export const removeAnnouncementNotifications = async (
  tx: Tx,
  announcementId: string,
) => {
  const where = { entityId: announcementId };
  const unread = await tx.notification.findMany({
    where: { ...where, isRead: false },
    select: { userId: true },
  });
  await tx.notification.deleteMany({ where });
  return unread.map(({ userId }) => userId);
};

// ---------- Results. Never a mark or a grade in the text ----------

export const notifyResultsFinalized = async (
  tx: Tx,
  offeredCourseId: string,
) => {
  const { disciplineId, course, term } =
    await tx.offeredCourse.findUniqueOrThrow({
      where: { id: offeredCourseId },
      select: {
        disciplineId: true,
        course: { select: { courseCode: true, title: true } },
        term: { select: { name: true } },
      },
    });
  const ready = await tx.studentCourseResult.count({
    where: { offeredCourseId, isFinalized: true },
  });

  return notify(tx, await disciplineStaff(tx, disciplineId), {
    type: Type.RESULTS_FINALIZED,
    title: `${course.courseCode} results are ready for review`,
    message: `${course.title}, ${term.name}: finalized for ${ready} student${ready === 1 ? "" : "s"}`,
    link: "/result-review",
    entityId: offeredCourseId,
  });
};

export const notifyResultsSubmitted = async (tx: Tx, submissionId: string) => {
  const { discipline, term } = await tx.disciplineTermResult.findUniqueOrThrow({
    where: { id: submissionId },
    select: {
      discipline: { select: { name: true } },
      term: { select: { name: true } },
    },
  });

  return notify(tx, await superAdmins(tx), {
    type: Type.RESULTS_SUBMITTED,
    title: "Results submitted for final review",
    message: `${discipline.name} has submitted its results of ${term.name}`,
    link: "/result-publication",
    entityId: submissionId,
  });
};

export const notifyResultsPublished = async (
  tx: Tx,
  term: Pick<AcademicTerm, "id" | "name">,
  publishedAt: Date,
) =>
  notify(tx, await studentsWithPublishedResults(tx, term.id, publishedAt), {
    type: Type.RESULTS_PUBLISHED,
    title: "Your results are published",
    message: `Your results of ${term.name} are available now`,
    link: "/results",
    entityId: term.id,
  });

// ---------- Assessments ----------

export const notifyAssessment = async (
  tx: Tx,
  {
    id,
    name,
    offeredCourseId,
  }: Pick<CourseAssessmentComponent, "id" | "name" | "offeredCourseId">,
  change: "CREATED" | "UPDATED",
) => {
  const { course } = await tx.offeredCourse.findUniqueOrThrow({
    where: { id: offeredCourseId },
    select: { course: { select: { courseCode: true, title: true } } },
  });
  const isNew = change === "CREATED";

  return notify(
    tx,
    await enrolledStudents(tx, [offeredCourseId]),
    {
      type: isNew ? Type.ASSESSMENT_CREATED : Type.ASSESSMENT_UPDATED,
      title: `${isNew ? "New assessment" : "Assessment changed"} in ${course.courseCode}`,
      message: `${name}, ${course.title}`,
      link: "/assessments",
      entityId: id,
    },
    // Creating runs Serializable: looking for old rows of a new assessment would
    // only make two teachers who save at the same time fail
    isNew ? [] : undefined,
  );
};

export const removeAssessmentNotifications = (tx: Tx, assessmentId: string) =>
  tx.notification.deleteMany({ where: { entityId: assessmentId } });

// ---------- Exam routine ----------

const examTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: EXAM_TIME_ZONE,
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

/** A whole routine: one notification per student, not one per course */
export const notifyRoutinePublished = async (
  tx: Tx,
  term: Pick<AcademicTerm, "id" | "name">,
  offeredCourseIds: string[],
) =>
  notify(tx, await enrolledStudents(tx, offeredCourseIds), {
    type: Type.EXAM_ROUTINE_PUBLISHED,
    title: "Exam routine published",
    message: `The exam routine of ${term.name} is available. Check your dates and rooms`,
    link: "/exam-routine",
    entityId: term.id,
  });

/** One exam. Each student reads about their own course, not the shared room. */
export const notifyExamSession = async (
  tx: Tx,
  examSessionId: string,
  change: "PUBLISHED" | "UNPUBLISHED",
) => {
  const session = await tx.examSession.findUniqueOrThrow({
    where: { id: examSessionId },
    select: {
      startTime: true,
      courses: {
        select: {
          offeredCourseId: true,
          offeredCourse: {
            select: { course: { select: { courseCode: true, title: true } } },
          },
        },
      },
    },
  });
  const when = examTime.format(session.startTime);
  const notified: string[] = [];
  const isPublished = change === "PUBLISHED";

  for (const { offeredCourseId, offeredCourse } of session.courses) {
    const { courseCode, title } = offeredCourse.course;
    const userIds = await notify(
      tx,
      await enrolledStudents(tx, [offeredCourseId]),
      {
        type: isPublished
          ? Type.EXAM_ROUTINE_PUBLISHED
          : Type.EXAM_ROUTINE_CHANGED,
        title: isPublished
          ? `${courseCode} exam scheduled`
          : `${courseCode} exam is being rescheduled`,
        message: isPublished
          ? `${title}: ${when}`
          : `${title}: the exam on ${when} was taken off the routine. Wait for the new date`,
        link: "/exam-routine",
        entityId: offeredCourseId,
      },
      // An unread older date must not stay next to the new one
      [Type.EXAM_ROUTINE_PUBLISHED, Type.EXAM_ROUTINE_CHANGED],
    );
    notified.push(...userIds);
  }
  return notified;
};

// ---------- Term registration ----------

const day = (date: Date) =>
  date.toLocaleDateString("en-GB", {
    timeZone: "UTC", // a date column has no time
    day: "numeric",
    month: "short",
    year: "numeric",
  });

export const notifyRegistrationOpened = async (
  tx: Tx,
  term: Pick<
    AcademicTerm,
    "id" | "name" | "registrationStart" | "registrationEnd"
  >,
) =>
  notify(tx, await studentsToRegister(tx, term.id), {
    type: Type.REGISTRATION_OPENED,
    title: "Term registration is open",
    message:
      term.registrationStart && term.registrationEnd
        ? `Register for ${term.name} from ${day(term.registrationStart)} to ${day(term.registrationEnd)}`
        : `You can register for ${term.name}`,
    link: "/term-registration",
    entityId: term.id,
  });

/** Other statuses are not announced */
export const notifyRegistrationDecided = async (
  tx: Tx,
  term: Pick<AcademicTerm, "id" | "name">,
  studentIds: string[],
  status: TermRegistrationStatus,
) => {
  const isApproved = status === TermRegistrationStatus.APPROVED;
  if (!isApproved && status !== TermRegistrationStatus.REJECTED) return [];

  return notify(
    tx,
    await usersOfStudents(tx, studentIds),
    {
      type: isApproved
        ? Type.REGISTRATION_APPROVED
        : Type.REGISTRATION_REJECTED,
      title: isApproved
        ? "Your term registration was approved"
        : "Your term registration was rejected",
      message: isApproved
        ? `You are registered for ${term.name}`
        : `Contact your discipline office about your registration for ${term.name}`,
      link: "/my-courses",
      entityId: term.id, // one registration per student and term
    },
    [Type.REGISTRATION_APPROVED, Type.REGISTRATION_REJECTED],
  );
};

// ---------- One class on one date ----------

const CLASS_TYPES = [
  Type.CLASS_CANCELLED,
  Type.CLASS_MOVED,
  Type.CLASS_RESTORED,
];

/** For the whole class and for the other teachers of the course */
export const notifyClassChange = async (
  tx: Tx,
  {
    offeredCourseId,
    teacherId,
    entityId,
    ...content
  }: Pick<INotificationContent, "type" | "title" | "message" | "entityId"> & {
    offeredCourseId: string;
    teacherId: string;
  },
) => {
  const [students, teachers] = await Promise.all([
    enrolledStudents(tx, [offeredCourseId]),
    otherTeachers(tx, offeredCourseId, teacherId),
  ]);
  return notify(
    tx,
    [...students, ...teachers],
    { ...content, entityId, link: "/schedule" },
    CLASS_TYPES,
  );
};

// ---------- Reminders from the discipline staff ----------

const ALERTS: Record<StudentAlertTopic, { title: string; link: string }> = {
  ATTENDANCE: { title: "Improve your attendance", link: "/attendance" },
  ASSESSMENT: {
    title: "Improve your CT and assessment marks",
    link: "/assessments",
  },
  OVERALL_STUDY: { title: "Improve your studies", link: "/my-courses" },
};

/** Every reminder is kept: a second one can be about something else */
export const notifyStudentAlert = async (
  tx: Tx,
  termId: string,
  studentId: string,
  { topic, message }: INotifyStudent,
) =>
  notify(
    tx,
    await usersOfStudents(tx, [studentId]),
    { type: Type.STUDENT_ALERT, ...ALERTS[topic], message, entityId: termId },
    [],
  );

/**
 * Completing a term deletes what these lead to. Only one term runs at a time, so
 * all of them belong to it or to an earlier one. Announcements and published
 * results stay.
 */
export const removeTermNotifications = (tx: Tx) =>
  tx.notification.deleteMany({
    where: {
      type: {
        in: [
          Type.RESULTS_FINALIZED,
          Type.RESULTS_SUBMITTED,
          Type.ASSESSMENT_CREATED,
          Type.ASSESSMENT_UPDATED,
          Type.EXAM_ROUTINE_PUBLISHED,
          Type.EXAM_ROUTINE_CHANGED,
          Type.REGISTRATION_OPENED,
          Type.REGISTRATION_APPROVED,
          Type.REGISTRATION_REJECTED,
          Type.STUDENT_ALERT,
          ...CLASS_TYPES,
        ],
      },
    },
  });
