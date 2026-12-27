import { Prisma } from "../../generated/prisma/client";
import AppError from "../errors/AppError";

const { Decimal } = Prisma;

// SINGLE_CHOICE: all or nothing.
// MULTIPLE_CHOICE: each correct pick earns marks / number of correct options.
// Wrong picks deduct nothing, but picking more options than there are
// correct answers scores 0.
export function grade(questions: any[], answers: any[]) {
  const map = new Map(answers.map((a) => [a.questionId, a.selectedOptionIds]));
  let attemptedCount = 0,
    correctCount = 0,
    wrongCount = 0;
  let total = new Decimal(0);

  const results = questions.map((q) => {
    const ids = (map.get(q.id) as string[] | undefined) || [];
    const set = new Set(ids); // removes duplicates

    if (ids.some((id) => !q.options.some((o: any) => o.id === id)))
      throw AppError.badRequest("Invalid option ID");

    const correct: string[] = q.options
      .filter((o: any) => o.isCorrect)
      .map((o: any) => o.id);
    const hits = correct.filter((id) => set.has(id)).length;

    const attempted = set.size > 0;
    const isCorrect =
      attempted && set.size === correct.length && hits === correct.length;

    let marks = new Decimal(0);

    if (isCorrect) {
      marks = new Decimal(q.marks);
    } else if (
      q.type === "MULTIPLE_CHOICE" &&
      hits > 0 &&
      set.size <= correct.length
    ) {
      marks = new Decimal(q.marks).times(hits).dividedBy(correct.length);
    }

    if (attempted) attemptedCount++;
    if (isCorrect) correctCount++;
    else if (attempted) wrongCount++; // includes partial answers

    total = total.plus(marks); // add before rounding

    return {
      questionId: q.id,
      selectedOptionIds: ids,
      isCorrect,
      marksAwarded: marks.toDecimalPlaces(2).toNumber(),
    };
  });

  return {
    totalQuestions: questions.length,
    attemptedCount,
    correctCount,
    wrongCount,
    // Trim 0.999999... first, then round once
    obtainedMarks: total.toDecimalPlaces(10).toDecimalPlaces(2).toNumber(),
    results,
  };
}
