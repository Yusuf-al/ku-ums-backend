import { prisma } from "../../lib/prisma";
import {
  toDateColumn,
  toDateString,
  todayString,
} from "../../utils/examSchedule.utils";

/** Holidays and exam days of the current term, or of the coming year without one */
export const getAcademicCalendar = async () => {
  const term = await prisma.academicTerm.findFirst({
    where: { isCurrent: true },
    select: { name: true, startDate: true, endDate: true },
  });
  const today = toDateColumn(todayString());

  const days = await prisma.academicCalendarDay.findMany({
    where: {
      isActive: true,
      type: { in: ["HOLIDAY", "EXAM_DAY"] },
      date: {
        gte: term && term.startDate < today ? term.startDate : today,
      },
    },
    select: { date: true, type: true, title: true },
    orderBy: { date: "asc" },
    take: 500,
  });

  return {
    term: term && {
      name: term.name,
      startDate: toDateString(term.startDate),
      endDate: term.endDate && toDateString(term.endDate),
    },
    days: days.map((day) => ({ ...day, date: toDateString(day.date) })),
  };
};
