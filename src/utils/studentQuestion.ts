export const studentQuestion = (q: any) => ({
  id: q.id,
  questionText: q.questionText,
  type: q.type,
  marks: q.marks,
  displayOrder: q.displayOrder,
  isRequired: q.isRequired,
  options: q.options.map((o: any) => ({
    id: o.id,
    optionText: o.optionText,
    displayOrder: o.displayOrder,
  })),
});
