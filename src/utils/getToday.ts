/** Today's calendar date + weekday in the institution's timezone. */

import { WeekDay } from "../../generated/prisma/client";

const TZ = process.env.APP_TIMEZONE ?? "Asia/Dhaka";

export const getToday = () => {
  const now = new Date();
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now); // YYYY-MM-DD
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    weekday: "long",
  })
    .format(now)
    .toUpperCase() as WeekDay; // MONDAY ... SUNDAY

  return { sessionDate: new Date(`${ymd}T00:00:00.000Z`), day: weekday };
};
