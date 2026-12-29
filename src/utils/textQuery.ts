import { Request } from "express";

/** Repeated parameters arrive as arrays; only plain text is a filter */
export const textQuery = (req: Request): Record<string, string | undefined> =>
  Object.fromEntries(
    Object.entries(req.query).filter(([, value]) => typeof value === "string"),
  ) as Record<string, string>;
