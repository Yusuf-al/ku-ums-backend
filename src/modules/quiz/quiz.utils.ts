export const inWindow = (start: Date, end: Date, now = new Date()) =>
  now >= start && now <= end;
export const deadline = (started: Date, duration: number | null, end: Date) =>
  duration
    ? new Date(Math.min(started.getTime() + duration * 60000, end.getTime()))
    : end;

// Partial marking for one question
export const scoreQuestion = (
  marks: number,
  options: { id: string; isCorrect: boolean }[],
  selectedIds: string[],
) => {
  const correctIds = new Set(
    options.filter((o) => o.isCorrect).map((o) => o.id),
  );
  const selected = [...new Set(selectedIds)];

  // Picking more options than there are correct answers scores zero
  if (!correctIds.size || selected.length > correctIds.size) return 0;

  const hits = selected.filter((id) => correctIds.has(id)).length;

  return Math.round((marks * hits * 100) / correctIds.size) / 100;
};
