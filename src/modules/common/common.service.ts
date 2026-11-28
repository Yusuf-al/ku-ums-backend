import { Prisma, RoomStatus, RoomType } from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { capitalize } from "../../utils/capitalize";
import { ClassroomFilters } from "./common.interface";
import {
  CreateAcademicBuildingInput,
  CreateClassroomInput,
  CreateManyAcademicBuildingInput,
  CreateManyClassroomInput,
  UpdateAcademicBuildingInput,
  UpdateClassroomInput,
} from "./common.validation";

const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === "P2002";

// CREATE
const createAcademicBuilding = async (payload: CreateAcademicBuildingInput) => {
  const existing = await prisma.academicBuilding.findUnique({
    where: { code: payload.code },
    select: { id: true },
  });
  if (existing) {
    throw AppError.conflict("A building with this code already exists");
  }

  try {
    return await prisma.academicBuilding.create({
      data: {
        name: capitalize(payload.name),
        code: payload.code.trim(),
        floors: payload.floors,
        location: payload.location.trim(),
        description: payload.description?.trim(),
      },
    });
  } catch (error) {
    // Two simultaneous requests: the unique constraint catches the loser
    if (isUniqueViolation(error)) {
      throw AppError.conflict("A building with this code already exists");
    }
    throw error;
  }
};

// UPDATE
const updateAcademicBuilding = async (
  id: string,
  payload: UpdateAcademicBuildingInput,
) => {
  const building = await prisma.academicBuilding.findUnique({
    where: { id },
    select: {
      id: true,
      floors: true,
      classrooms: { select: { floorNo: true } }, // adjust to your Classroom field name
    },
  });
  if (!building) throw AppError.notFound("Academic building not found");

  // Code must stay unique across other buildings
  if (payload.code) {
    const duplicate = await prisma.academicBuilding.findFirst({
      where: { code: payload.code, id: { not: id } },
      select: { id: true },
    });
    if (duplicate) {
      throw AppError.conflict("A building with this code already exists");
    }
  }

  // Don't allow reducing floors below the highest floor that has a classroom
  if (payload.floors !== undefined) {
    const highestUsedFloor = Math.max(
      0,
      ...building.classrooms.map((c) => c.floorNo),
    );
    if (payload.floors < highestUsedFloor) {
      throw AppError.badRequest(
        `Cannot reduce floors below ${highestUsedFloor}, classrooms already exist on that floor`,
      );
    }
  }

  try {
    return await prisma.academicBuilding.update({
      where: { id },
      data: payload,
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw AppError.conflict("A building with this code already exists");
    }
    throw error;
  }
};

const createManyAcademicBuildings = async (
  payload: CreateManyAcademicBuildingInput,
) => {
  const { buildings } = payload;
  const codes = buildings.map((b) => b.code);

  // One query to find every code that already exists
  const existing = await prisma.academicBuilding.findMany({
    where: { code: { in: codes } },
    select: { code: true },
  });

  if (existing.length > 0) {
    throw AppError.conflict(
      `These building codes already exist: ${existing.map((e) => e.code).join(", ")}`,
    );
  }

  try {
    // Single transaction: all buildings are created, or none
    return await prisma.$transaction(
      buildings.map((building) =>
        prisma.academicBuilding.create({
          data: {
            name: capitalize(building.name),
            code: building.code.trim(),
            floors: building.floors,
            location: building.location.trim(),
            description: building.description?.trim(),
          },
        }),
      ),
    );
  } catch (error) {
    // Another request created one of these codes between the check and the insert
    if (isUniqueViolation(error)) {
      throw AppError.conflict("One or more building codes already exist");
    }
    throw error;
  }
};

const assertFloorWithinBuilding = (
  floorNo: number,
  building: {
    name: string;
    floors: number;
  },
) => {
  if (!Number.isInteger(floorNo) || floorNo < 1) {
    throw AppError.badRequest("Floor number must be a positive integer");
  }

  if (floorNo > building.floors) {
    throw AppError.badRequest(
      `Floor ${floorNo} is above the ${building.floors} floors of "${building.name}"`,
    );
  }
};

const createClassroom = async (payload: CreateClassroomInput) => {
  const buildingName = capitalize(payload.buildingName.trim());

  // Find building
  const building = await prisma.academicBuilding.findFirst({
    where: {
      name: buildingName,
    },
    select: {
      id: true,
      name: true,
      code: true,
      floors: true,
    },
  });

  if (!building) {
    throw AppError.notFound(`Building "${buildingName}" does not exist`);
  }

  // Validate floor
  assertFloorWithinBuilding(payload.floorNo, {
    name: building.name,
    floors: Number(building.floors),
  });

  // Check duplicate classroom
  const duplicate = await prisma.classroom.findUnique({
    where: {
      academicBuildingId_roomNo: {
        academicBuildingId: building.id,
        roomNo: payload.roomNo,
      },
    },
    select: {
      id: true,
    },
  });

  if (duplicate) {
    throw AppError.conflict(
      `Room "${payload.roomNo}" already exists in ${building.name}`,
    );
  }

  try {
    return await prisma.classroom.create({
      data: {
        ...payload,
        buildingName: undefined,
        academicBuildingId: building.id,
      },
      include: {
        academicBuilding: {
          select: {
            id: true,
            name: true,
            code: true,
          },
        },
      },
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw AppError.conflict(
        `Room "${payload.roomNo}" already exists in ${building.name}`,
      );
    }

    throw error;
  }
};

const createManyClassrooms = async (payload: CreateManyClassroomInput) => {
  const { classrooms } = payload;

  if (!classrooms.length) {
    throw AppError.badRequest("At least one classroom is required");
  }

  // Normalize building names
  const buildingNames = [
    ...new Set(classrooms.map((item) => capitalize(item.buildingName.trim()))),
  ];

  // Fetch all buildings in one query
  const buildings = await prisma.academicBuilding.findMany({
    where: {
      name: {
        in: buildingNames,
      },
    },
    select: {
      id: true,
      name: true,
      code: true,
      floors: true,
    },
  });

  // Create building lookup map
  const buildingMap = new Map(
    buildings.map((building) => [building.name, building]),
  );

  // Check missing buildings
  const missingBuildings = buildingNames.filter(
    (name) => !buildingMap.has(name),
  );

  if (missingBuildings.length > 0) {
    throw AppError.notFound(
      `Building(s) not found: ${missingBuildings.join(", ")}`,
    );
  }

  // Build classroom rows and validate floors
  const rows = classrooms.map((item) => {
    const buildingName = capitalize(item.buildingName.trim());
    const building = buildingMap.get(buildingName)!;

    assertFloorWithinBuilding(item.floorNo, {
      name: building.name,
      floors: Number(building.floors),
    });

    const { buildingName: _, ...classroomData } = item;

    return {
      ...classroomData,
      academicBuildingId: building.id,
    };
  });

  // Check duplicate rooms inside the submitted payload
  const roomKeys = new Set<string>();
  const duplicatePayloadRooms: string[] = [];

  for (const row of rows) {
    const key = JSON.stringify([row.academicBuildingId, row.roomNo]);

    if (roomKeys.has(key)) {
      const building = buildings.find((b) => b.id === row.academicBuildingId);

      duplicatePayloadRooms.push(`${row.roomNo} (${building?.name})`);
    }

    roomKeys.add(key);
  }

  if (duplicatePayloadRooms.length > 0) {
    throw AppError.conflict(
      `Duplicate rooms in request: ${duplicatePayloadRooms.join(", ")}`,
    );
  }

  // Check existing rooms in database
  const existing = await prisma.classroom.findMany({
    where: {
      OR: rows.map((row) => ({
        academicBuildingId: row.academicBuildingId,
        roomNo: row.roomNo,
      })),
    },
    select: {
      roomNo: true,
      academicBuilding: {
        select: {
          name: true,
        },
      },
    },
  });

  if (existing.length > 0) {
    throw AppError.conflict(
      `These rooms already exist: ${existing
        .map((item) => `${item.roomNo} (${item.academicBuilding.name})`)
        .join(", ")}`,
    );
  }

  // Create all classrooms atomically
  try {
    return await prisma.$transaction(
      rows.map((data) =>
        prisma.classroom.create({
          data,
          include: {
            academicBuilding: {
              select: {
                id: true,
                name: true,
                code: true,
              },
            },
          },
        }),
      ),
    );
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw AppError.conflict(
        "One or more rooms already exist in their building",
      );
    }

    throw error;
  }
};

const updateClassroom = async (id: string, payload: UpdateClassroomInput) => {
  const classroom = await prisma.classroom.findUnique({
    where: { id },
    select: {
      id: true,
      roomNo: true,
      floorNo: true,
      academicBuildingId: true,
      academicBuilding: {
        select: {
          id: true,
          name: true,
          floors: true,
        },
      },
    },
  });

  if (!classroom) {
    throw AppError.notFound("Classroom not found");
  }

  const { buildingName, ...fields } = payload;

  // Resolve the target building
  let targetBuilding = classroom.academicBuilding;

  if (buildingName) {
    const normalizedBuildingName = capitalize(buildingName.trim());

    const building = await prisma.academicBuilding.findFirst({
      where: { name: normalizedBuildingName },
      select: {
        id: true,
        name: true,
        floors: true,
      },
    });

    if (!building) {
      throw AppError.notFound(
        `Building "${normalizedBuildingName}" does not exist`,
      );
    }

    targetBuilding = building;
  }

  const buildingChanged = targetBuilding.id !== classroom.academicBuildingId;

  const targetRoomNo = fields.roomNo?.trim() ?? classroom.roomNo;
  const targetFloorNo = fields.floorNo ?? classroom.floorNo;

  // Validate floor when floor or building changes
  if (fields.floorNo !== undefined || buildingChanged) {
    assertFloorWithinBuilding(targetFloorNo, {
      name: targetBuilding.name,
      floors: Number(targetBuilding.floors),
    });
  }

  // Check duplicate room number in the target building
  if (buildingChanged || targetRoomNo !== classroom.roomNo) {
    const duplicate = await prisma.classroom.findFirst({
      where: {
        academicBuildingId: targetBuilding.id,
        roomNo: targetRoomNo,
        id: { not: id },
      },
      select: { id: true },
    });

    if (duplicate) {
      throw AppError.conflict(
        `Room "${targetRoomNo}" already exists in ${targetBuilding.name}`,
      );
    }
  }

  try {
    return await prisma.classroom.update({
      where: { id },
      data: {
        roomNo: targetRoomNo,
        floorNo: targetFloorNo,
        academicBuildingId: targetBuilding.id,
      },
      include: {
        academicBuilding: {
          select: {
            id: true,
            name: true,
            code: true,
          },
        },
      },
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw AppError.conflict(
        `Room "${targetRoomNo}" already exists in ${targetBuilding.name}`,
      );
    }

    throw error;
  }
};

const getAllBuildings = async () => {
  const buildings = await prisma.academicBuilding.findMany({
    orderBy: { code: "asc" },
    include: {
      _count: { select: { classrooms: true } },
    },
  });

  return buildings.map(({ _count, ...building }) => ({
    ...building,
    totalClassrooms: _count.classrooms,
  }));
};

const getAllClassrooms = async (filters: ClassroomFilters = {}) => {
  const where: Prisma.ClassroomWhereInput = {};

  if (filters.buildingId) {
    where.academicBuildingId = filters.buildingId;
  }

  if (filters.roomType) {
    if (!(filters.roomType in RoomType)) {
      throw AppError.badRequest(`Invalid room type: ${filters.roomType}`);
    }
    where.roomType = filters.roomType as RoomType;
  }

  if (filters.status) {
    if (!(filters.status in RoomStatus)) {
      throw AppError.badRequest(`Invalid room status: ${filters.status}`);
    }
    where.status = filters.status as RoomStatus;
  }

  if (filters.floorNo !== undefined && filters.floorNo !== "") {
    const floorNo = Number(filters.floorNo);
    if (!Number.isInteger(floorNo) || floorNo < 0) {
      throw AppError.badRequest("floorNo must be a non-negative integer.");
    }
    where.floorNo = floorNo;
  }

  return prisma.classroom.findMany({
    where,
    orderBy: [{ academicBuilding: { code: "asc" } }, { roomNo: "asc" }],
    include: {
      academicBuilding: {
        select: { id: true, name: true, code: true },
      },
    },
  });
};

export const CommonService = {
  getAllBuildings,
  getAllClassrooms,
  createAcademicBuilding,
  updateAcademicBuilding,
  createManyAcademicBuildings,
  updateClassroom,
  createClassroom,
  createManyClassrooms,
};
