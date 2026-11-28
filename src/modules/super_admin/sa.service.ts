import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { IStaff } from "./sa.interface";
import { generateOfficialsId } from "../../utils/generateStaffId";

const createStaff = async (payload: IStaff) => {
  const {
    schoolId,
    jobTitle,
    userId,
    joiningDate,
    fatherName,
    motherName,
    district,
    upazilla,
    disciplineId,
    address,
    dateOfBirth,
  } = payload;

  if (!userId?.trim()) {
    throw AppError.badRequest("User ID is required");
  }

  if (!schoolId?.trim()) {
    throw AppError.badRequest("School ID is required");
  }

  if (!disciplineId?.trim()) {
    throw AppError.badRequest("Discipline ID is required");
  }

  if (!jobTitle?.trim()) {
    throw AppError.badRequest("Job title is required");
  }

  if (!joiningDate || !dateOfBirth) {
    throw AppError.badRequest("Joining date and date of birth are required");
  }

  const dob = new Date(dateOfBirth);
  const joining = new Date(joiningDate);
  const now = new Date();

  if (Number.isNaN(dob.getTime())) {
    throw AppError.badRequest("Invalid date of birth");
  }

  if (Number.isNaN(joining.getTime())) {
    throw AppError.badRequest("Invalid joining date");
  }

  // Normalize dates to midnight for date-only comparisons
  const normalizedDob = new Date(
    dob.getFullYear(),
    dob.getMonth(),
    dob.getDate(),
  );

  const normalizedJoining = new Date(
    joining.getFullYear(),
    joining.getMonth(),
    joining.getDate(),
  );

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (normalizedDob >= today) {
    throw AppError.badRequest("Date of birth must be earlier than today");
  }

  if (normalizedJoining > today) {
    throw AppError.badRequest("Joining date cannot be in the future");
  }

  if (normalizedJoining < normalizedDob) {
    throw AppError.badRequest(
      "Joining date cannot be earlier than date of birth",
    );
  }

  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },
    select: {
      id: true,
      role: true,
      uid: true,
    },
  });

  if (!user) {
    throw AppError.notFound("User not found");
  }

  const existingStaff = await prisma.staffProfile.findUnique({
    where: {
      userId,
    },
    select: {
      id: true,
      employeeNumber: true,
    },
  });

  if (existingStaff) {
    throw AppError.conflict("Staff profile already exists for this user");
  }

  const school = await prisma.school.findUnique({
    where: {
      id: schoolId,
    },
    select: {
      id: true,
    },
  });

  if (!school) {
    throw AppError.notFound("School not found");
  }

  const discipline = await prisma.discipline.findFirst({
    where: {
      id: disciplineId,
      schoolId,
    },
    select: {
      id: true,
    },
  });

  if (!discipline) {
    throw AppError.badRequest(
      "Selected discipline does not belong to the selected school",
    );
  }

  const employeeNumber = await generateOfficialsId(joining);

  if (!employeeNumber?.trim()) {
    throw AppError.badRequest("Failed to generate employee number");
  }

  const createdStaff = await prisma.$transaction(async (tx) => {
    // Recheck profile existence inside transaction
    const staffExists = await tx.staffProfile.findUnique({
      where: {
        userId,
      },
      select: {
        id: true,
      },
    });

    if (staffExists) {
      throw AppError.conflict("Staff profile already exists for this user");
    }

    // Ensure employee number is unique
    const employeeExists = await tx.staffProfile.findUnique({
      where: {
        employeeNumber,
      },
      select: {
        id: true,
      },
    });

    if (employeeExists) {
      throw AppError.conflict(
        "Generated employee number already exists. Please try again",
      );
    }

    const staff = await tx.staffProfile.create({
      data: {
        schoolId,
        disciplineId,
        userId: user.id,
        jobTitle: jobTitle.trim(),
        joiningDate: normalizedJoining,
        employeeNumber,
        fatherName: fatherName?.trim(),
        motherName: motherName?.trim(),
        district: district?.trim(),
        upazilla: upazilla?.trim(),
        address: address?.trim() || null,
        dateOfBirth: normalizedDob,
      },
    });

    await tx.user.update({
      where: {
        id: user.id,
      },
      data: {
        uid: staff.employeeNumber,
      },
    });

    return staff;
  });

  return createdStaff;
};

export const superAdminServices = {
  createStaff,
};
