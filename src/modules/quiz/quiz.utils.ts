export const inWindow = (start: Date, end: Date, now = new Date()) =>
  now >= start && now <= end;
export const deadline = (started: Date, duration: number | null, end: Date) =>
  duration
    ? new Date(Math.min(started.getTime() + duration * 60000, end.getTime()))
    : end;
