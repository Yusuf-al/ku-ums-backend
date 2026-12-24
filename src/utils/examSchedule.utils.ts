import { EXAM_TIME_ZONE, EXAM_UTC_OFFSET } from "./examSchedule.constant";

/** "2027-01-10" -> the Date stored in a @db.Date column */
export const toDateColumn = (date: string) => new Date(`${date}T00:00:00.000Z`);

/** Date column or timestamp -> "YYYY-MM-DD" (UTC part, as Prisma returns it) */
export const toDateString = (date: Date) => date.toISOString().slice(0, 10);

/** University-local date + "HH:mm" -> instant */
export const toInstant = (date: string, time: string) =>
  new Date(`${date}T${time}:00.000${EXAM_UTC_OFFSET}`);

const clockFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: EXAM_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Instant -> "HH:mm" in university local time */
export const toClock = (instant: Date) => clockFormat.format(instant);

export const todayString = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: EXAM_TIME_ZONE }).format(
    new Date(),
  );

// Back-to-back shifts (10-13 and 13-16) do not overlap
export const isOverlapping = (
  a: { start: Date; end: Date },
  b: { start: Date; end: Date },
) => a.start < b.end && b.start < a.end;
