import { z } from "zod";
import { TermStatus } from "../../../generated/prisma/client";

const optionalDateSchema = z.union([z.coerce.date(), z.null()]).optional();

export const createTermSchema = z
  .object({
    year: z.string(),
    termNo: z.string(),
    academicSession: z.string().trim().min(1).max(20),
    name: z.string().trim().min(1).max(100),
    startDate: z.coerce.date(),
    endDate: optionalDateSchema,
    registrationStart: optionalDateSchema,
    registrationEnd: optionalDateSchema,
    status: z.enum(TermStatus).optional(),
    isCurrent: z.boolean().optional().default(true),
  })
  .refine((data) => !data.endDate || data.endDate >= data.startDate, {
    message: "End date must be on or after the start date",
    path: ["endDate"],
  })
  .refine(
    (data) =>
      !data.registrationStart ||
      !data.registrationEnd ||
      data.registrationEnd >= data.registrationStart,
    {
      message:
        "Registration end date must be on or after registration start date",
      path: ["registrationEnd"],
    },
  );

export const updateTermSchema = z
  .object({
    startDate: z.coerce.date().optional(),
    endDate: optionalDateSchema,
    registrationStart: optionalDateSchema,
    registrationEnd: optionalDateSchema,
    status: z.enum(TermStatus).optional(),
  })
  .refine(
    (data) =>
      !data.startDate || !data.endDate || data.endDate >= data.startDate,
    {
      message: "End date must be on or after the start date",
      path: ["endDate"],
    },
  )
  .refine(
    (data) =>
      !data.registrationStart ||
      !data.registrationEnd ||
      data.registrationEnd >= data.registrationStart,
    {
      message:
        "Registration end date must be on or after registration start date",
      path: ["registrationEnd"],
    },
  );

export const getTermsQuerySchema = z.object({
  year: z.string().trim().optional(),
  termNo: z.string().trim().optional(),
  academicSession: z.string().trim().optional(),
  status: z.enum(TermStatus).optional(),
  isCurrent: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
});

export type IGetTermsQuery = z.infer<typeof getTermsQuerySchema>;

export type ICreateTerm = z.infer<typeof createTermSchema>;
export type IUpdateTermPayload = z.infer<typeof updateTermSchema>;
