import { z } from "zod";
export const saveAnswerSchema = z.object({
  selectedOptionIds: z.array(z.string().uuid()).max(20),
});
export const attemptParams = z.object({ attemptId: z.string().uuid() });
