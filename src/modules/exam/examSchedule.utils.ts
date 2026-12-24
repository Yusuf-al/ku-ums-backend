import { EXAM_WEEKEND_DAYS } from "./examSchedule.constant";
export const isWeekend = (date: Date) => EXAM_WEEKEND_DAYS.includes(date.getUTCDay());
export const normalizeDate = (date: string) => new Date(`${date}T00:00:00.000Z`);
export const getUniqueIds = (ids: string[]) => [...new Set(ids)];
