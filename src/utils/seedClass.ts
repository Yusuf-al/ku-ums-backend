import { RoomStatus, RoomType } from "../../generated/prisma/client";
import { prisma } from "../lib/prisma";

// Possible values for random picks
const FLOOR_OPTIONS = [4, 5, 6];
const ROOMS_PER_FLOOR_MIN = 15;
const ROOMS_PER_FLOOR_MAX = 20;
const CAPACITY_MIN = 40;
const CAPACITY_MAX = 50;

const LOCATIONS = [
  "Near Main Gate, Main Campus",
  "North Side of Central Field, Main Campus",
  "Beside the Central Library, Main Campus",
  "Near Administrative Building, Main Campus",
  "East Wing, Academic Zone",
  "West Wing, Academic Zone",
  "Opposite the Central Mosque, Main Campus",
  "South Side, Near Student Hall Area",
];

// code  -> short unique code (<= 30 chars, unique column)
// name  -> full building name
const BUILDINGS = [
  {
    no: 1,
    code: "1",
    name: "Academic Building-1",
    description:
      "Houses disciplines such as Architecture and Management & Business Administration",
  },
  {
    no: 2,
    code: "2",
    name: "Academic Building-2",
    description:
      "Houses Life Science School disciplines (such as Biotechnology and Genetic Engineering) and laboratories",
  },
  {
    no: 3,
    code: "3",
    name: "Academic Building-3",
    description:
      "Houses disciplines including Economics, Statistics, Sociology, Development Studies, Physics, and Business Administration",
  },
  {
    no: 4,
    code: "4",
    name: "Academic Building-4",
    description: "Newer academic building on the campus",
  },
];

const randomInt = (min: number, max: number) =>
  Math.floor(Math.random() * (max - min + 1)) + min;

const randomPick = <T>(arr: readonly T[]): T => {
  if (arr.length === 0) {
    throw new Error("randomPick: array is empty");
  }
  return arr[randomInt(0, arr.length - 1)] as T;
};

const floorLabel = (floorNo: number) =>
  floorNo === 0 ? "Ground Floor" : `Floor ${floorNo}`;

const buildRoomNo = (buildingNo: number, floorNo: number, seq: number) =>
  `${buildingNo}${floorNo + 1}${String(seq).padStart(3, "0")}`;

export async function seedAcademicBuildings() {
  // Seed only when both tables are empty
  const [buildingCount, classroomCount] = await Promise.all([
    prisma.academicBuilding.count(),
    prisma.classroom.count(),
  ]);

  if (buildingCount > 0 || classroomCount > 0) {
    console.log("🏫 Building seed skipped: data already exists.");
    return;
  }

  console.log("🏫 Seeding academic buildings and classrooms...");

  let totalRooms = 0;

  await prisma.$transaction(
    async (tx) => {
      for (const b of BUILDINGS) {
        const floors = randomPick(FLOOR_OPTIONS);

        const building = await tx.academicBuilding.create({
          data: {
            name: b.name,
            code: b.code,
            floors,
            location: randomPick(LOCATIONS),
            description: b.description,
          },
        });

        // floorNo 0 = ground floor, then 1, 2, ... up to floors - 1
        const classrooms = [];
        for (let floorNo = 0; floorNo < floors; floorNo++) {
          const roomsOnFloor = randomInt(
            ROOMS_PER_FLOOR_MIN,
            ROOMS_PER_FLOOR_MAX,
          );

          for (let seq = 1; seq <= roomsOnFloor; seq++) {
            const roomNo = buildRoomNo(b.no, floorNo, seq);

            classrooms.push({
              roomNo,
              title: `Room ${roomNo}`,
              description: `${floorLabel(floorNo)}, ${b.name}`,
              roomType: RoomType.CLASSROOM,
              floorNo,
              capacity: randomInt(CAPACITY_MIN, CAPACITY_MAX),
              status: RoomStatus.AVAILABLE,
              academicBuildingId: building.id,
            });
          }
        }

        await tx.classroom.createMany({ data: classrooms });
        totalRooms += classrooms.length;

        console.log(
          `   • ${b.name}: ${floors} floors, ${classrooms.length} rooms`,
        );
      }
    },
    { timeout: 60_000 },
  );

  console.log(
    `✅ Building seed complete: ${BUILDINGS.length} buildings, ${totalRooms} classrooms.`,
  );
}
