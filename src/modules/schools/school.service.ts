import config from "../../config";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { ISchool, IUpdateSchool } from "./school.interface";
import { capitalize } from "../../utils/capitalize";

/** A school's name and code are each used once in the university */
const assertSchoolIsUnique = async (
  { name, code }: Pick<ISchool, "name" | "code">,
  exceptId?: string,
) => {
  const existingSchool = await prisma.school.findFirst({
    where: {
      ...(exceptId && { id: { not: exceptId } }),
      OR: [
        { name: { equals: name, mode: "insensitive" } },
        { code: { equals: code, mode: "insensitive" } },
      ],
    },
    select: { id: true },
  });

  if (existingSchool) {
    throw AppError.conflict("A school with this name or code already exists");
  }
};

const createSchool = async (payload: ISchool) => {
  const { name, email, phone, code, description } = payload;

  const capitalizeName = capitalize(name.trim().toString());

  await assertSchoolIsUnique({ name: capitalizeName, code });

  const createdSchool = await prisma.school.create({
    data: {
      name: capitalizeName,
      code,
      email,
      phone,
      description,
    },
  });

  return createdSchool;
};

const updateSchool = async (id: string, payload: IUpdateSchool) => {
  const school = await prisma.school.findUnique({ where: { id } });

  if (!school) {
    throw AppError.notFound("School not found");
  }

  const name = payload.name ? capitalize(payload.name) : school.name;

  await assertSchoolIsUnique({ name, code: payload.code ?? school.code }, id);

  return prisma.school.update({ where: { id }, data: { ...payload, name } });
};

const getAllSchool = async () => {
  const schools = await prisma.school.findMany();

  if (schools.length === 0) {
    return "No school data present right now";
  }

  return schools;
};

const createManySchools = async (payload: ISchool[]) => {
  if (!payload.length) {
    throw AppError.badRequest("Please provide at least one school");
  }

  // Capitalize school names
  const schools = payload.map((school) => ({
    ...school,
    name: capitalize(school.name.trim()),
  }));

  // Check duplicates within the request
  const uniqueSchools = new Set<string>();

  for (const school of schools) {
    const key = `${school.name.toLowerCase()}-${school.code.toLowerCase()}`;

    if (uniqueSchools.has(key)) {
      throw AppError.conflict(
        `Duplicate school in request: ${school.name} (${school.code})`,
      );
    }

    uniqueSchools.add(key);
  }

  // Check existing schools in the database
  const existingSchools = await prisma.school.findMany({
    where: {
      OR: schools.map(({ name, code }) => ({
        name,
        code,
      })),
    },
    select: {
      name: true,
      code: true,
    },
  });

  if (existingSchools.length > 0) {
    throw AppError.conflict("School with this name and code already exists");
  }

  // Create multiple schools
  const createdSchools = await prisma.school.createMany({
    data: schools,
  });

  return createdSchools;
};

export const schoolServices = {
  createSchool,
  getAllSchool,
  createManySchools,
  updateSchool,
};
