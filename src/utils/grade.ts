export function grade(questions: any[], answers: any[]) {
  const map = new Map(answers.map((a) => [a.questionId, a.selectedOptionIds]));
  let attemptedCount = 0,
    correctCount = 0,
    wrongCount = 0,
    obtainedMarks = 0;
  const results = questions.map((q) => {
    const ids = (map.get(q.id) as string[] | undefined) || [];
    const set = new Set(ids);
    if (ids.some((id) => !q.options.some((o: any) => o.id === id)))
      throw Error("Invalid option ID");
    const correct = q.options
      .filter((o: any) => o.isCorrect)
      .map((o: any) => o.id);
    const attempted = set.size > 0;
    if (attempted) attemptedCount++;
    const isCorrect =
      attempted &&
      set.size === correct.length &&
      correct.every((id: string) => set.has(id));
    const marksAwarded = isCorrect ? Number(q.marks) : 0;
    if (isCorrect) {
      correctCount++;
      obtainedMarks += marksAwarded;
    } else if (attempted) wrongCount++;
    return {
      questionId: q.id,
      selectedOptionIds: ids,
      isCorrect,
      marksAwarded,
    };
  });
  return {
    totalQuestions: questions.length,
    attemptedCount,
    correctCount,
    wrongCount,
    obtainedMarks,
    results,
  };
}
