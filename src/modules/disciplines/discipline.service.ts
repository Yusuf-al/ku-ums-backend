import { School } from "../../../generated/prisma/browser";
import { SchoolWhereInput } from "../../../generated/prisma/models";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { capitalize } from "../../utils/capitalize";
import {
  ICreateDiscipline,
  IDiscipline,
  IUpdateDiscipline,
} from "./discipline.interface";

/** Within a school, a discipline's name and code are each used once */
const assertDisciplineIsUnique = async (
  { name, code, schoolId }: { name: string; code: string; schoolId: string },
  exceptId?: string,
) => {
  const existingDiscipline = await prisma.discipline.findFirst({
    where: {
      schoolId,
      ...(exceptId && { id: { not: exceptId } }),
      OR: [
        { name: { equals: name, mode: "insensitive" } },
        { code: { equals: code, mode: "insensitive" } },
      ],
    },
    select: { id: true },
  });

  if (existingDiscipline) {
    throw AppError.conflict(
      "A discipline with this name or code already exists in this school",
    );
  }
};

const createDiscipline = async (payload: ICreateDiscipline) => {
  const { name, email, phone, code, description, schoolId } = payload;

  const existingSchool = await prisma.school.findUnique({
    where: { id: schoolId },
    select: { id: true },
  });

  if (!existingSchool) {
    throw AppError.badRequest("Please select a valid school");
  }

  // Normalize discipline name
  const disciplineName = capitalize(name.trim());

  await assertDisciplineIsUnique({ name: disciplineName, code, schoolId });

  const createdDiscipline = await prisma.discipline.create({
    data: {
      name: disciplineName,
      code: code.trim(),
      email: email ?? null,
      phone: phone ?? null,
      description: description ?? null,
      schoolId,
    },
  });

  return createdDiscipline;
};

const updateDiscipline = async (id: string, payload: IUpdateDiscipline) => {
  const discipline = await prisma.discipline.findUnique({
    where: { id },
    include: {
      _count: { select: { students: true, teachers: true, staffs: true } },
    },
  });

  if (!discipline) {
    throw AppError.notFound("Discipline not found");
  }

  const { students, teachers, staffs } = discipline._count;
  const code = payload.code ?? discipline.code;

  // Student and employee IDs contain the code, so it is fixed once they exist
  if (code !== discipline.code && students + teachers + staffs > 0) {
    throw AppError.conflict(
      "The code is part of student and employee IDs, so it can't change once the discipline has members",
    );
  }

  const name = payload.name ? capitalize(payload.name) : discipline.name;

  await assertDisciplineIsUnique(
    { name, code, schoolId: discipline.schoolId },
    id,
  );

  return prisma.discipline.update({
    where: { id },
    data: { ...payload, name },
  });
};

// const createManyDisciplines = async (payload: IDiscipline[]) => {
//   const disciplines = payload.map((discipline) => ({
//     ...discipline,
//     name: capitalize(discipline.name.trim()),
//   }));

//   // Check whether the school exists
//   const schoolName = disciplines[0]?.schoolName;

//   if (!schoolName) {
//     throw AppError.badRequest("Please select a school first");
//   }

//   const isSchoolExist = await prisma.school.findUnique({
//     where: {
//       name: schoolName ,
//     },
//   });

//   if (!isSchoolExist) {
//     throw AppError.badRequest("Please select a valid school");
//   }

//   // Ensure every discipline belongs to the same school
//   // const hasDifferentSchool = disciplines.some(
//   //   (discipline) => discipline.schoolId !== schoolId,
//   // );

//   // if (hasDifferentSchool) {
//   //   throw AppError.badRequest("All disciplines must belong to the same school");
//   // }

//   // Check duplicates within the request
//   const uniqueDisciplines = new Set<string>();

//   for (const discipline of disciplines) {
//     const key = `${discipline.name.toLowerCase()}-${discipline.code.toLowerCase()}`;

//     if (uniqueDisciplines.has(key)) {
//       throw AppError.conflict(
//         `Duplicate discipline in request: ${discipline.name} (${discipline.code})`,
//       );
//     }

//     uniqueDisciplines.add(key);
//   }

//   // Check existing disciplines in the database
//   const existingDisciplines = await prisma.discipline.findMany({
//     where: {
//       id:isSchoolExist.id,
//       OR: disciplines.map(({ name, code }) => ({
//         name,
//         code,
//       })),
//     },
//     select: {
//       name: true,
//       code: true,
//     },
//   });

//   if (existingDisciplines.length > 0) {
//     throw AppError.conflict(
//       "One or more disciplines with the same name and code already exist",
//     );
//   }

//   // Insert all disciplines
//   const createdDisciplines = await prisma.discipline.createMany({
//     data: disciplines,
//   });

//   return createdDisciplines;
// };

const createManyDisciplines = async (payload: IDiscipline[]) => {
  // 1. Validate request
  if (!Array.isArray(payload) || payload.length === 0) {
    throw AppError.badRequest("Please provide at least one discipline.");
  }

  // 2. Normalize and validate the data
  const disciplines = payload.map((discipline) => {
    const name = discipline.name?.trim();
    const code = discipline.code?.trim();
    const school = discipline.schoolName?.trim();

    if (!name || !code || !school) {
      throw AppError.badRequest(
        "Discipline name, code, and school are required.",
      );
    }

    return {
      name: capitalize(name),
      code,
      description: discipline.description?.trim() || null,
      school,
    };
  });

  // 3. Detect duplicate codes within the request
  const seenCodes = new Set<string>();

  for (const discipline of disciplines) {
    const key = discipline.code.toLowerCase();

    if (seenCodes.has(key)) {
      throw AppError.conflict(
        `Duplicate discipline code in request: ${discipline.code}`,
      );
    }

    seenCodes.add(key);
  }

  // 4. Find ALL schools referenced in the request (one query)
  const requestedSchoolNames = [
    ...new Set(disciplines.map((discipline) => discipline.school)),
  ];

  const schools = await prisma.school.findMany({
    where: { name: { in: requestedSchoolNames } },
    select: { id: true, name: true },
  });

  // Case-insensitive lookup: school name -> school id
  const schoolIdByName = new Map(
    schools.map((school) => [school.name.trim().toLowerCase(), school.id]),
  );

  const missingSchools = requestedSchoolNames.filter(
    (name) => !schoolIdByName.has(name.toLowerCase()),
  );

  if (missingSchools.length > 0) {
    throw AppError.badRequest(
      `School(s) not found: ${missingSchools.map((s) => `"${s}"`).join(", ")}`,
    );
  }

  // 5. Attach the correct schoolId to EACH discipline
  const disciplinesWithSchool = disciplines.map(
    ({ school, ...discipline }) => ({
      ...discipline,
      schoolId: schoolIdByName.get(school.toLowerCase())!,
    }),
  );

  // 6. Check for existing disciplines (same school + same name or code)
  const existingDisciplines = await prisma.discipline.findMany({
    where: {
      schoolId: {
        in: [...new Set(disciplinesWithSchool.map((d) => d.schoolId))],
      },
    },
    select: { name: true, code: true, schoolId: true },
  });

  const existingKeys = new Set<string>();
  for (const existing of existingDisciplines) {
    existingKeys.add(
      `${existing.schoolId}:code:${existing.code.toLowerCase()}`,
    );
    existingKeys.add(
      `${existing.schoolId}:name:${existing.name.toLowerCase()}`,
    );
  }

  const conflicts = disciplinesWithSchool.filter(
    ({ schoolId, name, code }) =>
      existingKeys.has(`${schoolId}:code:${code.toLowerCase()}`) ||
      existingKeys.has(`${schoolId}:name:${name.toLowerCase()}`),
  );

  if (conflicts.length > 0) {
    throw AppError.conflict(
      `These disciplines already exist: ${conflicts
        .map(({ name, code }) => `${name} (${code})`)
        .join(", ")}`,
    );
  }

  // 7. Insert all disciplines, each with its own schoolId
  const createdDisciplines = await prisma.discipline.createMany({
    data: disciplinesWithSchool,
    skipDuplicates: true,
  });

  return {
    count: createdDisciplines.count,
    message: `${createdDisciplines.count} discipline(s) created successfully.`,
  };
};

const getAllDiscipline = async () => {
  const disciplines = await prisma.discipline.findMany({
    include: {
      school: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  if (disciplines.length === 0) {
    return "No disciplines data present right now";
  }

  return disciplines;
};

export const disciplineServices = {
  createDiscipline,
  getAllDiscipline,
  createManyDisciplines,
  updateDiscipline,
};
