import { z } from "zod";
import { RoomType, RoomStatus } from "../../../generated/prisma/client";

// Base fields (no defaults, shared by create and update)
const academicBuildingBaseSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Building name must be at least 2 characters")
    .max(150, "Building name cannot exceed 150 characters"),

  code: z
    .string()
    .trim()
    .min(1, "Building code is required")
    .max(30, "Building code cannot exceed 30 characters")
    .transform((value) => value.toUpperCase()), // keeps codes consistent: "ab1" and "AB1" are the same building

  floors: z.coerce
    .number()
    .int("Floors must be a whole number")
    .min(1, "A building must have at least 1 floor")
    .max(100, "Floors cannot exceed 100"),

  location: z
    .string()
    .trim()
    .min(2, "Location must be at least 2 characters")
    .max(255, "Location cannot exceed 255 characters"),

  description: z.string().trim().max(5000).nullable().optional(),
});

// CREATE
export const createAcademicBuildingSchema = academicBuildingBaseSchema;

// UPDATE: every field optional, but at least one must be sent
export const updateAcademicBuildingSchema = academicBuildingBaseSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided to update",
  });

export const createManyAcademicBuildingSchema = z.object({
  buildings: z
    .array(createAcademicBuildingSchema) // reuses the single-create schema (code is already uppercased)
    .min(1, "At least one building is required")
    .max(100, "You can create at most 100 buildings at once")
    .superRefine((items, ctx) => {
      const seen = new Set<string>();
      items.forEach((item, index) => {
        if (seen.has(item.code)) {
          ctx.addIssue({
            code: "custom",
            message: `Duplicate code "${item.code}" in request`,
            path: [index, "code"],
          });
        }
        seen.add(item.code);
      });
    }),
});

const classroomBaseSchema = z.object({
  // Used to look up academicBuildingId
  buildingName: z
    .string()
    .trim()
    .min(2, "Building name must be at least 2 characters")
    .max(150),

  roomNo: z.string().trim().min(1, "Room number is required").max(30),

  title: z
    .string()
    .trim()
    .min(2, "Title must be at least 2 characters")
    .max(150, "Title cannot exceed 150 characters"),

  description: z.string().trim().max(5000).nullable().optional(),

  roomType: z.enum(RoomType).optional(), // DB default: CLASSROOM

  floorNo: z.coerce
    .number()
    .int("Floor must be a whole number")
    .min(0, "Floor cannot be negative")
    .max(100),

  capacity: z.coerce
    .number()
    .int()
    .positive("Capacity must be greater than zero")
    .max(10000)
    .nullable()
    .optional(),

  status: z.enum(RoomStatus).optional(), // DB default: AVAILABLE
});

// CREATE (single)
export const createClassroomSchema = classroomBaseSchema;

// CREATE (many)
export const createManyClassroomSchema = z.object({
  classrooms: z
    .array(classroomBaseSchema)
    .min(1, "At least one classroom is required")
    .max(200, "You can create at most 200 classrooms at once")
    .superRefine((items, ctx) => {
      const seen = new Set<string>();
      items.forEach((item, index) => {
        const key = `${item.buildingName.toLowerCase()}|${item.roomNo}`;
        if (seen.has(key)) {
          ctx.addIssue({
            code: "custom",
            message: `Duplicate room "${item.roomNo}" in building "${item.buildingName}"`,
            path: [index, "roomNo"],
          });
        }
        seen.add(key);
      });
    }),
});

// UPDATE: any single field, at least one required
export const updateClassroomSchema = classroomBaseSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided to update",
  });

export type CreateManyAcademicBuildingInput = z.infer<
  typeof createManyAcademicBuildingSchema
>;

export type CreateAcademicBuildingInput = z.infer<
  typeof createAcademicBuildingSchema
>;
export type UpdateAcademicBuildingInput = z.infer<
  typeof updateAcademicBuildingSchema
>;

export type CreateClassroomInput = z.infer<typeof createClassroomSchema>;
export type CreateManyClassroomInput = z.infer<
  typeof createManyClassroomSchema
>;
export type UpdateClassroomInput = z.infer<typeof updateClassroomSchema>;
