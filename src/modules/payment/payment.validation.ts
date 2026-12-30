import { z } from "zod";

const startPaymentSchema = z.object({
  client: z.enum(["web", "app"]).default("web"),
});

export const paymentValidation = { startPaymentSchema };
