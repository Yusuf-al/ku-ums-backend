import { WeekDay } from "../../../generated/prisma/client";

/**
 * Plans the weekly classes of many courses at once. It only calculates: loading
 * and saving are in the service, and every clash is checked again on saving.
 */

const HOUR = 60;
const STEP = 30;
const DAY_START = 8 * HOUR;
const DAY_END = 21 * HOUR;

/** Classes are planned inside these hours, so 1 PM to 2 PM stays free */
const TEACHING_HOURS = [
  { from: 9 * HOUR, to: 13 * HOUR },
  { from: 14 * HOUR, to: 17 * HOUR },
];
const DAYS = Object.values(WeekDay);
const ATTEMPTS = 40;

/**
 * Lower is better. The good times score below 100, so the primary floor always comes
 * before a secondary one. Only a room with enough seats, or a lab for a lab course,
 * is more important than the floor.
 */
const PENALTY = { floor: 200, unsuitableRoom: 5_000, notPlaced: 100_000 };

export interface IPlanCourse {
  id: string;
  type: string | null;
  credit: number;
  instructorIds: string[];
  /** Students who take the same courses, e.g. "2nd Year|1st Term" */
  group: string;
  students: number;
}

export interface IPlanRoom {
  id: string;
  capacity: number | null;
  isLab: boolean;
  /** 0 = primary floor, 1 = first secondary floor, ... */
  floorRank: number;
}

/** Something that is busy: "room:<id>", "teacher:<id>" or "group:<name>" */
export interface IBusyTime {
  keys: string[];
  day: WeekDay;
  start: number;
  end: number;
}

export interface IPlannedClass {
  courseId: string;
  minutes: number;
  /** null: no place was found, `problem` says why */
  place: { day: WeekDay; start: number; end: number; roomId: string } | null;
  problem?: string;
}

const roomKey = (id: string) => `room:${id}`;
const teacherKey = (id: string) => `teacher:${id}`;
const groupKey = (group: string) => `group:${group}`;
export const planKeys = { room: roomKey, teacher: teacherKey, group: groupKey };

export const isLabCourse = (type: string | null) =>
  /lab|sessional|practical/i.test(type ?? "");

/**
 * Length of every weekly class of a course.
 * Lab: 2 hours per credit in one class, at most 3 hours.
 * Theory: one class of 1 hour per credit, rounded up (3 credits = 3, 1.5 credits = 2).
 */
export const weeklyClasses = (credit: number, type: string | null) => {
  if (isLabCourse(type)) {
    const minutes = Math.ceil((credit * 2 * HOUR) / STEP) * STEP;
    return [Math.min(Math.max(minutes, HOUR), 3 * HOUR)];
  }
  // A course can have only one class per day
  const count = Math.min(Math.max(Math.ceil(credit), 1), DAYS.length);
  return Array<number>(count).fill(HOUR);
};

/** Every half hour is one bit */
const toMask = (start: number, end: number) => {
  let mask = 0;
  for (let time = DAY_START; time < DAY_END; time += STEP) {
    if (time < end && time + STEP > start) {
      mask |= 1 << ((time - DAY_START) / STEP);
    }
  }
  return mask;
};

const countBits = (mask: number) => {
  let count = 0;
  for (let rest = mask; rest; rest &= rest - 1) count++;
  return count;
};

/** Always the same order of numbers, so the same input gives the same draft */
const makeRandom = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};

const slotsFor = (minutes: number) =>
  TEACHING_HOURS.flatMap(({ from, to }) => {
    const slots = [];
    for (let start = from; start + minutes <= to; start += STEP) {
      const end = start + minutes;
      slots.push({
        start,
        end,
        mask: toMask(start, end),
        // The half hours just before and after the class
        edges: toMask(start - STEP, end + STEP) & ~toMask(start, end),
        opens: start === from,
      });
    }
    return slots;
  });

const planOnce = (
  courses: IPlanCourse[],
  rooms: IPlanRoom[],
  busyTimes: IBusyTime[],
  random: () => number,
) => {
  const busy = new Map<string, number>();
  const at = (key: string, day: WeekDay) => `${key}:${day}`;
  const maskOf = (key: string, day: WeekDay) => busy.get(at(key, day)) ?? 0;
  const occupy = (key: string, day: WeekDay, mask: number) =>
    busy.set(at(key, day), maskOf(key, day) | mask);

  for (const item of busyTimes) {
    const mask = toMask(item.start, item.end);
    for (const key of item.keys) occupy(key, item.day, mask);
  }

  const hasLab = rooms.some((room) => room.isLab);
  let score = 0;

  // The longest classes first: they have the fewest places
  const queue = courses
    .map((course) => ({
      course,
      lengths: weeklyClasses(course.credit, course.type),
      order: random(),
    }))
    .sort((a, b) => b.lengths[0]! - a.lengths[0]! || a.order - b.order);

  const planned: IPlannedClass[] = [];
  for (const { course, lengths } of queue) {
    const isLab = isLabCourse(course.type);
    const people = [
      groupKey(course.group),
      ...course.instructorIds.map(teacherKey),
    ];
    const usedDays: number[] = [];
    let lastRoom: string | undefined;

    for (const minutes of lengths) {
      let best: { place: IPlannedClass["place"]; score: number } | null = null;
      let arePeopleFree = false;

      for (const [dayIndex, day] of DAYS.entries()) {
        if (usedDays.includes(dayIndex)) continue; // one class per course per day

        const peopleMask = people.reduce(
          (mask, key) => mask | maskOf(key, day),
          0,
        );
        const groupMask = maskOf(groupKey(course.group), day);

        for (const slot of slotsFor(minutes)) {
          if (peopleMask & slot.mask) continue;
          arePeopleFree = true;

          // Lower is better: even days, no gaps, days apart, early hours
          const timeScore =
            countBits(peopleMask) * 1.5 +
            (groupMask && !(groupMask & slot.edges) ? 4 : 0) +
            (usedDays.some((used) => Math.abs(used - dayIndex) === 1) ? 6 : 0) +
            (slot.start - 9 * HOUR) / 120;

          for (const room of rooms) {
            const roomMask = maskOf(roomKey(room.id), day);
            if (roomMask & slot.mask) continue;

            const spare = (room.capacity ?? course.students) - course.students;
            const total =
              timeScore +
              // No half hours that are too short for another class
              (slot.opens || roomMask & slot.edges ? 0 : 3) +
              (spare < 0 ? PENALTY.unsuitableRoom - spare : spare / 50) +
              room.floorRank * PENALTY.floor +
              (lastRoom && lastRoom !== room.id ? 3 : 0) +
              (hasLab && isLab && !room.isLab ? PENALTY.unsuitableRoom : 0) +
              (room.isLab && !isLab ? 10 : 0) +
              random() * 2;

            if (!best || total < best.score) {
              best = {
                score: total,
                place: {
                  day,
                  start: slot.start,
                  end: slot.end,
                  roomId: room.id,
                },
              };
            }
          }
        }
      }

      if (!best?.place) {
        score += PENALTY.notPlaced;
        planned.push({
          courseId: course.id,
          minutes,
          place: null,
          problem: arePeopleFree
            ? "No room on the chosen floors is free when the teacher and students are"
            : "The teacher and students have no free time together",
        });
        continue;
      }

      const { day, start, end, roomId } = best.place;
      for (const key of [...people, roomKey(roomId)]) {
        occupy(key, day, toMask(start, end));
      }
      usedDays.push(DAYS.indexOf(day));
      lastRoom = roomId;
      score += best.score;
      planned.push({ courseId: course.id, minutes, place: best.place });
    }
  }
  return { planned, score };
};

/** Plans several times in a different order and returns the best plan */
export const planClasses = (
  courses: IPlanCourse[],
  rooms: IPlanRoom[],
  busyTimes: IBusyTime[],
): IPlannedClass[] => {
  const random = makeRandom(1);
  let best = planOnce(courses, rooms, busyTimes, random);
  for (let attempt = 1; attempt < ATTEMPTS; attempt++) {
    const next = planOnce(courses, rooms, busyTimes, random);
    if (next.score < best.score) best = next;
  }
  return best.planned;
};
