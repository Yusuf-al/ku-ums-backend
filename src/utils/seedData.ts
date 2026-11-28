import { UserRole } from "../../generated/prisma/client";
import { prisma } from "../lib/prisma";

// bcrypt hash of the shared password ("ramin") for every seeded user
const PASSWORD_HASH =
  "$2b$10$CsFmWkxGldJf07pmlLlcp.ndnStliUMlMv9.LjL2yMY0vaHdggAc6";

const SCHOOL_IDS = [
  "77930976-d69b-4551-a711-9f027c25867b", // school for the FIRST three disciplines
  "be84b2e8-1de9-4f79-b55a-5e8e73088278", // school for the LAST two disciplines
];

const DISCIPLINE_IDS = [
  "639ed06a-c937-40f4-a85b-08322c1f32a6",
  "7fe795ff-bf4c-43dc-9c10-1ef846f7c21e",
  "e8332b9e-9226-45bd-95ab-aa21d8397897",
  "09f8b679-b4d9-42d1-b010-95dee5c05380",
  "491f76b8-8973-4ae8-ae75-f893ddf4b925",
];

// Same order as DISCIPLINE_IDS
const DISCIPLINE_CODES = ["05", "08", "06", "04", "02"];

// Each discipline with its own code and school
const DISCIPLINES = DISCIPLINE_IDS.map((id, i) => ({
  id,
  code: DISCIPLINE_CODES[i] as string,
  schoolId: (i < 3 ? SCHOOL_IDS[0] : SCHOOL_IDS[1]) as string,
}));

const TEACHERS_PER_DISCIPLINE = 3;
const STAFF_PER_DISCIPLINE = 2;

/**
 * Admission sessions. Student ID = <session end year, last 2 digits>
 *                                  <discipline code><serial in that discipline+session>
 *  e.g. code 02, session 2025-2026 -> 260201, 260202 ...
 *       code 02, session 2026-2027 -> 270201, 270202 ...
 * Total students per discipline = sum of the counts below (5).
 */
const ADMISSION_SESSIONS = [
  { label: "2025-2026", yy: "26", admissionDate: "2025-08-01", count: 3 },
  { label: "2026-2027", yy: "27", admissionDate: "2026-08-01", count: 2 },
];

// Joining years drive the teacher / staff ID prefix
const TEACHER_JOINING_YEARS = [2019, 2021, 2023];
const STAFF_JOINING_YEARS = [2020, 2022];

const COMMON_USER_FIELDS = {
  passwordHash: PASSWORD_HASH,
  status: "ACTIVE" as const,
  isEmailVerified: true,
  isPhoneVerified: true,
  isFirstPasswordChanged: true,
};

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
const pad = (n: number, len = 3) => String(n).padStart(len, "0");

const pick = <T>(arr: readonly T[], i: number): T => {
  if (arr.length === 0) throw new Error("pick: array is empty");
  return arr[i % arr.length] as T;
};

const MALE_NAMES = [
  "Rahim Uddin",
  "Karim Hossain",
  "Sabbir Ahmed",
  "Arif Hasan",
  "Imran Khan",
  "Tanvir Rahman",
  "Mahmudul Haque",
  "Rakib Hasan",
  "Shahriar Alam",
  "Nayeem Islam",
  "Faisal Ahmed",
  "Hasibul Karim",
  "Mehedi Hasan",
  "Rubel Mia",
  "Sohel Rana",
];
const FEMALE_NAMES = [
  "Nusrat Jahan",
  "Tania Akter",
  "Mim Sultana",
  "Sadia Islam",
  "Lamia Rahman",
  "Farzana Yasmin",
  "Rumana Akter",
  "Jannatul Ferdous",
  "Shirin Akter",
  "Maliha Khan",
  "Tasnim Ara",
  "Sumaiya Haque",
  "Ritu Parvin",
  "Mousumi Das",
  "Nazma Begum",
];
const LOCATIONS = [
  { district: "Khulna", upazilla: "Dumuria" },
  { district: "Khulna", upazilla: "Batiaghata" },
  { district: "Jashore", upazilla: "Sadar" },
  { district: "Satkhira", upazilla: "Kalaroa" },
  { district: "Bagerhat", upazilla: "Fakirhat" },
  { district: "Narail", upazilla: "Lohagara" },
  { district: "Magura", upazilla: "Sreepur" },
  { district: "Jhenaidah", upazilla: "Kaliganj" },
];
// Adjust to match your DesignationType enum
const DESIGNATIONS = [
  "PROFESSOR",
  "ASSOCIATE_PROFESSOR",
  "ASSISTANT_PROFESSOR",
  "LECTURER",
];
const STAFF_TITLES = [
  "Office Assistant",
  "Accountant",
  "Lab Technician",
  "Librarian",
  "Clerk",
];

const personName = (i: number) =>
  i % 2 === 0 ? pick(MALE_NAMES, i / 2) : pick(FEMALE_NAMES, (i - 1) / 2);

const dob = (base: number, i: number) => {
  const month = pad((i % 12) + 1, 2);
  const day = pad((i % 27) + 1, 2);
  return d(`${base + (i % 4)}-${month}-${day}`);
};

export async function seedDatabase() {
  // Only seed when the database is completely empty
  const [users, students, teachers, staff] = await Promise.all([
    prisma.user.count(),
    prisma.student.count(),
    prisma.teacher.count(),
    prisma.staffProfile.count(),
  ]);

  if (users > 0 || students > 0 || teachers > 0 || staff > 0) {
    console.log("🌱 Seed skipped: database already contains data.");
    return;
  }

  // Every discipline must exist AND belong to the school we expect
  const found = await prisma.discipline.findMany({
    where: { id: { in: DISCIPLINE_IDS } },
    select: { id: true, schoolId: true },
  });
  const schoolByDiscipline = new Map(found.map((x) => [x.id, x.schoolId]));

  const invalid = DISCIPLINES.filter(
    (disc) => schoolByDiscipline.get(disc.id) !== disc.schoolId,
  );
  if (invalid.length > 0) {
    console.warn(
      `⚠️ Seed skipped: discipline/school mismatch or missing for: ${invalid
        .map((x) => `${x.code} (${x.id})`)
        .join(", ")}`,
    );
    return;
  }

  console.log("🌱 Seeding initial data...");

  let studentCount = 0;
  let teacherCount = 0;
  let staffCount = 0;

  await prisma.$transaction(
    async (tx) => {
      // 1) Super admin (no student/teacher/staff profile)
      await tx.user.create({
        data: {
          ...COMMON_USER_FIELDS,
          uid: "SUPERADMIN001",
          name: "Super Admin",
          email: "superadmin@example.com",
          phone: "01700000000",
          role: UserRole.SUPER_ADMIN,
        },
      });

      for (const discipline of DISCIPLINES) {
        const { id: disciplineId, code, schoolId } = discipline;

        // 2) Students — user.uid === student.studentId
        //    ID = <session yy><discipline code><serial within discipline + session>
        for (const session of ADMISSION_SESSIONS) {
          for (let serial = 1; serial <= session.count; serial++) {
            studentCount++;
            const n = studentCount;
            const name = personName(n);
            const loc = pick(LOCATIONS, n);
            const studentId = `${session.yy}${code}${pad(serial, 2)}`;

            await tx.user.create({
              data: {
                ...COMMON_USER_FIELDS,
                uid: studentId,
                name,
                email: `student${n}@example.com`,
                phone: `0171${pad(n, 7)}`,
                role: UserRole.STUDENT,
                student: {
                  create: {
                    studentId,
                    disciplineId,
                    fatherName: `Father of ${name}`,
                    motherName: `Mother of ${name}`,
                    district: loc.district,
                    upazilla: loc.upazilla,
                    address: `${loc.upazilla}, ${loc.district}`,
                    admissionSession: session.label,
                    dateOfBirth: dob(2002, n),
                    admissionDate: d(session.admissionDate),
                    status: "ACTIVE",
                  },
                },
              },
            });
          }
        }

        // Teachers and staff share ONE running serial per discipline
        // ID = <joining year yy><discipline code><serial of total teachers + staff>
        let employeeSerial = 0;

        // 3) Teachers — user.uid === teacher.employeeOId
        for (let k = 0; k < TEACHERS_PER_DISCIPLINE; k++) {
          teacherCount++;
          employeeSerial++;
          const n = teacherCount;
          const name = `Dr. ${personName(n + 7)}`;
          const loc = pick(LOCATIONS, n + 2);
          const joiningYear = pick(TEACHER_JOINING_YEARS, k);
          const employeeOId = `${String(joiningYear).slice(-2)}${code}${pad(employeeSerial, 2)}`;

          await tx.user.create({
            data: {
              ...COMMON_USER_FIELDS,
              uid: employeeOId,
              name,
              email: `teacher${n}@example.com`,
              phone: `0172${pad(n, 7)}`,
              role: UserRole.TEACHER,
              teacher: {
                create: {
                  employeeOId,
                  fatherName: `Father of ${name}`,
                  motherName: `Mother of ${name}`,
                  district: loc.district,
                  upazilla: loc.upazilla,
                  address: `${loc.upazilla}, ${loc.district}`,
                  designation: pick(DESIGNATIONS, k) as any,
                  dateOfBirth: dob(1980, n),
                  joiningDate: d(`${joiningYear}-01-15`),
                  employmentStatus: "ACTIVE",
                  officeLocation: `Room ${100 + n}`,
                  schoolId,
                  disciplineId,
                },
              },
            },
          });
        }

        // 4) Staff — user.uid === staffProfile.employeeNumber
        for (let k = 0; k < STAFF_PER_DISCIPLINE; k++) {
          staffCount++;
          employeeSerial++;
          const n = staffCount;
          const name = personName(n + 3);
          const loc = pick(LOCATIONS, n + 4);
          const joiningYear = pick(STAFF_JOINING_YEARS, k);
          const employeeNumber = `${String(joiningYear).slice(-2)}${code}${pad(employeeSerial, 2)}`;

          await tx.user.create({
            data: {
              ...COMMON_USER_FIELDS,
              uid: employeeNumber,
              name,
              email: `staff${n}@example.com`,
              phone: `0173${pad(n, 7)}`,
              role: UserRole.STAFF,
              staffProfile: {
                create: {
                  employeeNumber,
                  jobTitle: pick(STAFF_TITLES, n),
                  fatherName: `Father of ${name}`,
                  motherName: `Mother of ${name}`,
                  district: loc.district,
                  upazilla: loc.upazilla,
                  address: `${loc.upazilla}, ${loc.district}`,
                  dateOfBirth: dob(1985, n),
                  joiningDate: d(`${joiningYear}-03-01`),
                  employmentStatus: "ACTIVE",
                  schoolId,
                  disciplineId,
                },
              },
            },
          });
        }
      }
    },
    { timeout: 60_000 }, // many sequential inserts; default 5s is too short
  );

  console.log(
    `✅ Seed complete: 1 super admin, ${studentCount} students, ${teacherCount} teachers, ${staffCount} staff.`,
  );
}
