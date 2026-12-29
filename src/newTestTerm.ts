import { createInterface } from "node:readline/promises";
import { AcademicTerm, Prisma } from "../generated/prisma/client";
import config from "./config";
import { prisma } from "./lib/prisma";
import {
  deleteChatFiles,
  deleteChatGroups,
} from "./modules/courseChat/courseChat.cleanup";
import { removeTermNotifications } from "./modules/notification/notification.events";
import { EXAM_WEEKEND_DAYS } from "./utils/examSchedule.constant";
import {
  toDateColumn,
  toDateString,
  todayString,
} from "./utils/examSchedule.utils";

/**
 * For testing: deletes every unfinished term with its data and starts a new, short
 * one that is already running today. Published results are kept.
 *   npx tsx src/newTestTerm.ts    shows the plan, then asks before doing it
 */
const DAY = 86_400_000;
const addDays = (date: Date, days: number) =>
  new Date(date.getTime() + days * DAY);
const period = (from: Date, to: Date | null) =>
  `${toDateString(from)} to ${to ? toDateString(to) : "?"}`;

// Days from the start of the term, which is the last Sunday
const TIMELINE = {
  registrationStart: -7,
  registrationEnd: 13,
  examStart: 21,
  examDays: 10,
  end: 39,
};
const PAST_TERM_WEEKS = 25;

/** A session runs from July to June */
const labelsOf = (startDate: Date) => {
  const year = startDate.getUTCFullYear();
  const first = startDate.getUTCMonth() >= 6 ? year : year - 1;
  return { year: String(year), academicSession: `${first}-${first + 1}` };
};

const today = toDateColumn(todayString());
const start = addDays(today, -today.getUTCDay());

const unfinished = {
  completedAt: null,
} satisfies Prisma.AcademicTermWhereInput;

/** Completed terms dated in the future would come after the new one in the CGPA */
const alignPastTerms = (completed: AcademicTerm[]) => {
  if (completed.every((term) => (term.endDate ?? term.startDate) < start)) {
    return [];
  }
  return completed.map((term, i) => {
    const weeks = (completed.length - i) * PAST_TERM_WEEKS;
    const startDate = addDays(start, -weeks * 7);
    return {
      id: term.id,
      name: term.name,
      old: `${term.academicSession}, ${period(term.startDate, term.endDate)}`,
      data: {
        ...labelsOf(startDate),
        startDate,
        endDate: addDays(startDate, PAST_TERM_WEEKS * 7 - 10),
        registrationStart: addDays(startDate, -14),
        registrationEnd: addDays(startDate, 13),
      },
    };
  });
};

const makePlan = async () => {
  const terms = await prisma.academicTerm.findMany({
    orderBy: [{ startDate: "asc" }, { termNo: "asc" }],
  });
  const completed = terms.filter((term) => term.completedAt);

  const published = await prisma.studentTermEnrollment.count({
    where: { term: unfinished, resultPublishedAt: { not: null } },
  });
  if (published) {
    throw new Error(
      `${published} student(s) have published results in a term that is not completed. Complete it in Term Management first, so that they are kept`,
    );
  }

  const isSecond = completed.at(-1)?.termNo === "1";
  return {
    remove: terms.filter((term) => !term.completedAt),
    align: alignPastTerms(completed),
    term: {
      name: isSecond ? "2nd Term" : "1st Term",
      termNo: isSecond ? "2" : "1",
      ...labelsOf(start),
      startDate: start,
      endDate: addDays(start, TIMELINE.end),
      registrationStart: addDays(start, TIMELINE.registrationStart),
      registrationEnd: addDays(start, TIMELINE.registrationEnd),
      status: "REGISTRATION_OPEN",
      isCurrent: true,
    } satisfies Prisma.AcademicTermCreateInput,
    examDays: Array.from(
      { length: TIMELINE.end - TIMELINE.examStart },
      (_, i) => addDays(start, TIMELINE.examStart + i),
    )
      .filter((date) => !EXAM_WEEKEND_DAYS.includes(date.getUTCDay()))
      .slice(0, TIMELINE.examDays),
  };
};

type Plan = Awaited<ReturnType<typeof makePlan>>;

const showPlan = async ({ remove, align, term, examDays }: Plan) => {
  const [offered, registrations, chats, results] = await Promise.all([
    prisma.offeredCourse.count(),
    prisma.studentTermRegistration.count(),
    prisma.chatGroup.count(),
    prisma.studentCourseResult.count({
      where: { enrollment: { resultPublishedAt: { not: null } } },
    }),
  ]);

  console.log("DELETED FOR GOOD");
  for (const t of remove) {
    console.log(`  - term ${t.name} ${t.academicSession} (${t.status})`);
  }
  console.log(
    `  - ${offered} offered courses, ${registrations} registration requests, ${chats} chat groups`,
  );
  console.log(
    "  - class schedules, attendance, exam routine and calendar, assessments, unpublished marks",
  );
  console.log(
    `\nKEPT\n  - ${results} published course results with GPA and CGPA\n  - all users, courses, rooms, schools and disciplines`,
  );
  if (align.length) {
    console.log("\nDATES CORRECTED (completed terms, results unchanged)");
    for (const { name, old, data } of align) {
      console.log(
        `  - ${name}: ${old}\n    becomes ${data.academicSession}, ${period(data.startDate, data.endDate)}`,
      );
    }
  }
  console.log(`\nNEW TERM: ${term.name} ${term.academicSession}`);
  console.log(
    `  registration  ${period(term.registrationStart, term.registrationEnd)}`,
  );
  console.log(`  classes from  ${toDateString(term.startDate)}`);
  console.log(`  exams         ${period(examDays[0]!, examDays.at(-1)!)}`);
  console.log(`  term ends     ${toDateString(term.endDate)}\n`);
};

const apply = ({ align, term, examDays }: Plan) =>
  prisma.$transaction(
    async (tx) => {
      const published = { resultPublishedAt: { not: null } };
      const countResults = () =>
        tx.studentCourseResult.count({ where: { enrollment: published } });
      const before = await countResults();

      const { files } = await deleteChatGroups(tx, {});

      // The year of study is stored on the registration only
      await tx.$executeRaw`
        UPDATE "student_term_enrollments" e
        SET "academicYear" = r."academicYear",
            "academicTerm" = r."academicRegTerm"
        FROM "student_term_registrations" r
        WHERE r."studentId" = e."studentId"
          AND r."academicTermId" = e."termId"
          AND e."academicYear" IS NULL`;

      // Children first: most foreign keys are RESTRICT
      await tx.courseAssessmentMark.deleteMany();
      await tx.quizAttempt.deleteMany();
      await tx.quiz.deleteMany();
      await tx.courseAssessmentComponent.deleteMany();
      await tx.studentAttendance.deleteMany();
      await tx.classSession.deleteMany();
      await tx.classSchedule.deleteMany();
      await tx.examSession.deleteMany();
      await tx.academicCalendarDay.deleteMany();
      await tx.studentTermRegistrationCourse.deleteMany();
      await tx.studentTermRegistration.deleteMany();
      await tx.disciplineTermResult.deleteMany();
      await tx.studentCourseResult.deleteMany({
        where: { enrollment: { resultPublishedAt: null } },
      });
      await tx.studentTermEnrollment.deleteMany({
        where: { resultPublishedAt: null },
      });
      await tx.offeredCourse.deleteMany();
      await tx.course.updateMany({
        where: { isOffered: true },
        data: { isOffered: false },
      });
      await removeTermNotifications(tx);
      await tx.academicTerm.deleteMany({ where: unfinished });

      for (const { id, data } of align) {
        await tx.academicTerm.update({ where: { id }, data });
      }
      await tx.academicTerm.create({ data: term });
      await tx.academicCalendarDay.createMany({
        data: examDays.map((date) => ({
          date,
          type: "EXAM_DAY" as const,
          title: "Term final examination",
        })),
      });

      if ((await countResults()) !== before) {
        throw new Error("Published results would change");
      }
      return files;
    },
    { maxWait: 15_000, timeout: 180_000 },
  );

const main = async () => {
  const { host, pathname } = new URL(`${config.db_url}`);
  console.log(`Database: ${host}${pathname}\n`);

  const plan = await makePlan();
  await showPlan(plan);

  const input = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  const answer = await input.question(
    'This cannot be undone. Type "yes" and press Enter to do it: ',
  );
  input.close();
  if (answer.trim().toLowerCase() !== "yes") {
    console.log("Nothing was changed.");
    return;
  }

  await deleteChatFiles(await apply(plan));
  console.log(
    `✅ Done. ${plan.term.name} ${plan.term.academicSession} is open for registration.`,
  );
};

main()
  .catch((error) => {
    console.error(
      "Failed, nothing was changed:",
      error instanceof Error ? error.message : error,
    );
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
