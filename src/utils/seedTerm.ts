import { AcademicCalendarDayType, Prisma } from "../../generated/prisma/client";
import { prisma } from "../lib/prisma";
import { EXAM_WEEKEND_DAYS } from "./examSchedule.constant";
import { toDateColumn, toDateString, todayString } from "./examSchedule.utils";

// Day 0 = first day of classes, always a Sunday
const TIMELINE = {
  minDaysBeforeStart: 10,
  registrationEnd: 13, // open from today until the end of the second week
  examStart: 16 * 7,
  examDays: 10,
  termEnd: 19 * 7 + 4,
};

// Holidays with a fixed date, as month-day. Eid and Puja dates change every
// year: add them in the academic calendar.
const HOLIDAYS: Record<string, string> = {
  "02-21": "International Mother Language Day",
  "03-26": "Independence Day",
  "04-14": "Bengali New Year",
  "05-01": "May Day",
  "12-16": "Victory Day",
  "12-25": "Christmas Day",
};

const addDays = (date: Date, days: number) => {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
};

const buildCalendar = (startDate: Date, endDate: Date) => {
  const days: Prisma.AcademicCalendarDayCreateManyInput[] = [];
  const examStart = addDays(startDate, TIMELINE.examStart);
  let examDays = 0;

  for (let date = startDate; date <= endDate; date = addDays(date, 1)) {
    const holiday = HOLIDAYS[toDateString(date).slice(5)];

    if (holiday) {
      days.push({
        date,
        type: AcademicCalendarDayType.HOLIDAY,
        title: holiday,
      });
    } else if (
      date >= examStart &&
      examDays < TIMELINE.examDays &&
      !EXAM_WEEKEND_DAYS.includes(date.getUTCDay())
    ) {
      examDays++;
      days.push({
        date,
        type: AcademicCalendarDayType.EXAM_DAY,
        title: "Term final examination",
      });
    }
  }

  return days;
};

/**
 * The next academic term, open for registration from today, with its holidays and
 * exam days. Courses, teachers, classes and registrations are left to the users.
 */
export async function seedTerm(db: Prisma.TransactionClient = prisma) {
  // Seed only when there is no term at all
  if ((await db.academicTerm.count()) > 0) {
    console.log("📅 Term seed skipped: a term already exists.");
    return;
  }

  const today = toDateColumn(todayString());
  let startDate = addDays(today, TIMELINE.minDaysBeforeStart);
  while (startDate.getUTCDay() !== 0) startDate = addDays(startDate, 1);

  const endDate = addDays(startDate, TIMELINE.termEnd);
  const registrationEnd = addDays(startDate, TIMELINE.registrationEnd);
  const calendar = buildCalendar(startDate, endDate);

  // A session runs from July to June
  const year = startDate.getUTCFullYear();
  const firstYear = startDate.getUTCMonth() >= 6 ? year : year - 1;

  await db.academicTerm.create({
    data: {
      name: "1st Term",
      termNo: "1",
      year: String(year),
      academicSession: `${firstYear}-${firstYear + 1}`,
      startDate,
      endDate,
      registrationStart: today,
      registrationEnd,
      status: "REGISTRATION_OPEN",
      isCurrent: true,
    },
  });
  await db.academicCalendarDay.createMany({
    data: calendar,
    skipDuplicates: true,
  });

  const exams = calendar.filter((d) => d.type === "EXAM_DAY");
  console.log(
    `✅ Term seed complete: 1st Term ${firstYear}-${firstYear + 1}, open for registration.`,
  );
  console.table({
    Registration: {
      from: toDateString(today),
      to: toDateString(registrationEnd),
    },
    Term: { from: toDateString(startDate), to: toDateString(endDate) },
    "Exam days": {
      from: toDateString(exams[0]!.date as Date),
      to: toDateString(exams.at(-1)!.date as Date),
    },
  });
}
