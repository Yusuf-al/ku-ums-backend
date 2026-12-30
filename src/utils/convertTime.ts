import { Prisma, WeekDay } from "../../generated/prisma/client";
import AppError from "../errors/AppError";

// Convert "11:00 AM" into minutes from midnight
export const toMinutes = (time: string): number => {
  const match = time.trim().match(/^(0?[1-9]|1[0-2]):([0-5]\d)\s*(AM|PM)$/i);

  if (!match) {
    throw AppError.badRequest(
      `Invalid time format: ${time}. Example: 12:00 PM`,
    );
  }

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const period = match[3]!.toUpperCase();

  if (period === "AM") {
    if (hours === 12) hours = 0;
  } else {
    if (hours !== 12) hours += 12;
  }

  return hours * 60 + minutes;
};

/** 780 -> "01:00 PM" */
export const toTimeText = (minutes: number): string => {
  const hours = Math.floor(minutes / 60);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(hours % 12 || 12)}:${pad(minutes % 60)} ${hours < 12 ? "AM" : "PM"}`;
};

export const toTimeColumn = (time: string): Date => {
  const match = time.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);

  if (!match) {
    throw AppError.badRequest(`Invalid time format: ${time}`);
  }

  let [, hours, minutes, period] = match;

  let hour = Number(hours);
  const minute = Number(minutes);

  period = period!.toUpperCase();

  if (hour < 1 || hour > 12 || minute < 0 || minute > 59) {
    throw AppError.badRequest(`Invalid time value: ${time}`);
  }

  if (period === "PM" && hour !== 12) hour += 12;
  if (period === "AM" && hour === 12) hour = 0;

  const date = new Date();

  date.setHours(hour, minute, 0, 0);

  return date;
};

// Validate time format and ordering
export const validateScheduleTime = (startTime: string, endTime: string) => {
  const start = toMinutes(startTime);
  const end = toMinutes(endTime);

  if (end <= start) {
    throw AppError.badRequest("End time must be after start time");
  }

  return { start, end };
};

// Check whether two time ranges overlap
export const isTimeOverlapping = (
  existingStart: string,
  existingEnd: string,
  newStart: number,
  newEnd: number,
) => {
  const oldStart = toMinutes(existingStart);
  const oldEnd = toMinutes(existingEnd);

  return oldStart < newEnd && oldEnd > newStart;
};
