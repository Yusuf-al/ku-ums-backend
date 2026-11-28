import { prisma } from "../lib/prisma";

type CourseSeed = {
  courseCode: string;
  title: string;
  credit: number;
  type: "Theory" | "Sessional" | "Lab" | "Practical";
};

// Each course list belongs ONLY to the discipline id it is keyed under.
const COURSES_BY_DISCIPLINE: {
  disciplineId: string;
  disciplineName: string;
  courses: CourseSeed[];
}[] = [
  {
    disciplineId: "639ed06a-c937-40f4-a85b-08322c1f32a6",
    disciplineName: "Forestry and Wood Technology Discipline",
    courses: [
      {
        courseCode: "FWT 1101",
        title: "Introduction to Forestry",
        credit: 3,
        type: "Theory",
      },
      {
        courseCode: "FWT 1102",
        title: "Introduction to Forestry Sessional",
        credit: 1,
        type: "Sessional",
      },
      {
        courseCode: "FWT 1103",
        title: "Forest Botany and Dendrology",
        credit: 3,
        type: "Theory",
      },
      {
        courseCode: "FWT 1104",
        title: "Forest Botany and Dendrology Sessional",
        credit: 1,
        type: "Sessional",
      },
      {
        courseCode: "FWT 1105",
        title: "Wood Structure and Properties",
        credit: 3,
        type: "Theory",
      },
      {
        courseCode: "FWT 1201",
        title: "Forest Tree Physiology",
        credit: 3,
        type: "Theory",
      },
      {
        courseCode: "FWT 1207",
        title: "Geology and Soil Science",
        credit: 3,
        type: "Theory",
      },
      {
        courseCode: "FWT 1209",
        title: "Introduction to Environmental Science",
        credit: 3,
        type: "Theory",
      },
    ],
  },
  {
    disciplineId: "7fe795ff-bf4c-43dc-9c10-1ef846f7c21e",
    disciplineName: "Agrotechnology Discipline",
    courses: [
      {
        courseCode: "AT 1101",
        title: "Fundamentals of Agronomy",
        credit: 3,
        type: "Theory",
      },
      {
        courseCode: "AT 1102",
        title: "Fundamentals of Agronomy Sessional and Fieldwork",
        credit: 1,
        type: "Sessional",
      },
      {
        courseCode: "AT 1103",
        title: "Introductory Soil Science",
        credit: 3,
        type: "Theory",
      },
      {
        courseCode: "AT 1104",
        title: "Introductory Soil Science Sessional and Fieldwork",
        credit: 1,
        type: "Sessional",
      },
      {
        courseCode: "AT 1105",
        title: "Agricultural Botany",
        credit: 3,
        type: "Theory",
      },
      {
        courseCode: "AT 1106",
        title: "Agricultural Botany Sessional and Fieldwork",
        credit: 1,
        type: "Sessional",
      },
      {
        courseCode: "AT 1201",
        title: "Weed Management",
        credit: 2,
        type: "Theory",
      },
      {
        courseCode: "AT 1203",
        title: "Fundamentals of Horticulture",
        credit: 2,
        type: "Theory",
      },
    ],
  },
  {
    disciplineId: "e8332b9e-9226-45bd-95ab-aa21d8397897",
    disciplineName: "Fisheries & Marine Resource Technology Discipline",
    courses: [
      {
        courseCode: "FMRT 1101",
        title: "Fisheries Zoology",
        credit: 3,
        type: "Theory",
      },
      {
        courseCode: "FMRT 1201",
        title: "Estuarine and Marine Ecology",
        credit: 3,
        type: "Theory",
      },
      {
        courseCode: "FMRT 1202",
        title: "Estuarine and Marine Ecology Sessional and Field Work",
        credit: 1,
        type: "Sessional",
      },
      {
        courseCode: "FMRT 1203",
        title: "Planktology",
        credit: 3,
        type: "Theory",
      },
      {
        courseCode: "FMRT 1204",
        title: "Planktology Sessional and Field Work",
        credit: 1,
        type: "Sessional",
      },
      {
        courseCode: "FMRT 1205",
        title: "Fish Biochemistry",
        credit: 3,
        type: "Theory",
      },
      {
        courseCode: "FMRT 1206",
        title: "Fish Biochemistry Sessional",
        credit: 1,
        type: "Sessional",
      },
      {
        courseCode: "FMRT 1207",
        title: "Ichthyology",
        credit: 3,
        type: "Theory",
      },
    ],
  },
  {
    disciplineId: "09f8b679-b4d9-42d1-b010-95dee5c05380",
    disciplineName: "Urban and Rural Planning Discipline",
    courses: [
      {
        courseCode: "URP 1121",
        title: "History of Human Settlements",
        credit: 3,
        type: "Theory",
      },
      {
        courseCode: "URP 1131",
        title: "Geography for Planners",
        credit: 3,
        type: "Theory",
      },
      {
        courseCode: "Cartography (Studio/Project)",
        title: "Cell Biology Sessional",
        credit: 1.5,
        type: "Sessional",
      },
      {
        courseCode: "URP 1221",
        title: "Introduction to Urban Affairs and Planning",
        credit: 3,
        type: "Theory",
      },
      {
        courseCode: "URP 2111",
        title: "Rural Planning I",
        credit: 3,
        type: "Theory",
      },
      {
        courseCode: "URP 2112",
        title: "Rural Planning I (Fieldwork)",
        credit: 1,
        type: "Sessional",
      },
      {
        courseCode: "URP 2125",
        title: "Introduction to Landscape and Urban Design",
        credit: 3,
        type: "Theory",
      },
      {
        courseCode: "URP 2124",
        title: "Site and Area Planning Technique",
        credit: 3,
        type: "Theory",
      },
    ],
  },
  {
    disciplineId: "491f76b8-8973-4ae8-ae75-f893ddf4b925",
    disciplineName: "Computer Science and Engineering Discipline",
    courses: [
      {
        courseCode: "CSE 1100",
        title: "Computer Fundamentals Laboratory",
        credit: 1,
        type: "Lab",
      },
      {
        courseCode: "CSE 1101",
        title: "Structured Programming",
        credit: 3,
        type: "Theory",
      },
      {
        courseCode: "CSE 1102",
        title: "Structured Programming Laboratory",
        credit: 1.5,
        type: "Theory",
      },
      {
        courseCode: "CSE 1103",
        title: "Discrete Mathematics",
        credit: 3,
        type: "Theory",
      },
      {
        courseCode: "CSE 2101",
        title: "Data Structures",
        credit: 3,
        type: "Theory",
      },
      {
        courseCode: "CSE 2102",
        title: "Data Structures Laboratory",
        credit: 1.5,
        type: "Lab",
      },
      {
        courseCode: "CSE 2103",
        title: "Numerical Methods for Engineers",
        credit: 3,
        type: "Theory",
      },
    ],
  },
];

export async function seedCourses() {
  const disciplineIds = COURSES_BY_DISCIPLINE.map((d) => d.disciplineId);

  // 1) All target disciplines must exist (foreign key safety)
  const existingDisciplines = await prisma.discipline.findMany({
    where: { id: { in: disciplineIds } },
    select: { id: true },
  });
  const existingIds = new Set(existingDisciplines.map((d) => d.id));
  const missing = COURSES_BY_DISCIPLINE.filter(
    (d) => !existingIds.has(d.disciplineId),
  );

  if (missing.length > 0) {
    console.warn(
      `⚠️ Course seed skipped: discipline(s) not found: ${missing
        .map((d) => d.disciplineName)
        .join(", ")}`,
    );
    return;
  }

  // 2) Skip courses that already exist in the same discipline (safe to re-run)
  const existingCourses = await prisma.course.findMany({
    where: { disciplineId: { in: disciplineIds } },
    select: { courseCode: true, disciplineId: true },
  });
  const existingKeys = new Set(
    existingCourses.map(
      (c) => `${c.disciplineId}:${c.courseCode.toLowerCase()}`,
    ),
  );

  const data = COURSES_BY_DISCIPLINE.flatMap(({ disciplineId, courses }) =>
    courses
      .filter(
        (c) =>
          !existingKeys.has(`${disciplineId}:${c.courseCode.toLowerCase()}`),
      )
      .map((c) => ({
        courseCode: c.courseCode,
        title: c.title,
        description: null,
        type: c.type,
        credit: c.credit,
        isOffered: false,
        status: "ACTIVE" as const,
        disciplineId,
      })),
  );

  if (data.length === 0) {
    console.log("📚 Course seed skipped: all courses already exist.");
    return;
  }

  const result = await prisma.course.createMany({ data });
  console.log(`✅ Course seed complete: ${result.count} courses created.`);
}
