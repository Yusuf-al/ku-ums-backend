import jwt, { JwtPayload, SignOptions } from "jsonwebtoken";
import config from "../config";
import AppError from "../errors/AppError";
import { AccessList, UserRole } from "../../generated/prisma/client";

const createToken = (
  payload: JwtPayload,
  sec_token: string,
  expiretime: SignOptions,
) => {
  const token = jwt.sign(payload, sec_token, {
    expiresIn: expiretime,
  } as SignOptions);

  return token;
};

// const verifyToken = (accessToken: string, sec_token: string) => {
//   try {
//     const verifiedToken = jwt.verify(accessToken, sec_token);
//     if (typeof verifiedToken === "string") throw new Error("Invalid Token");
//     return {
//       success: true,
//       token: verifiedToken,
//     };
//   } catch (error: any) {
//     console.log("Invalid Token", error);
//     return {
//       success: true,
//       error: error.message,
//     };
//   }
// };

const verifyToken = (accessToken: string, sec_token: string) => {
  try {
    const verifiedToken = jwt.verify(accessToken, sec_token);

    if (typeof verifiedToken === "string") {
      throw new Error("Invalid Token");
    }

    return {
      success: true,
      token: verifiedToken,
    };
  } catch (error) {
    return {
      success: false,
      token: null,
    };
  }
};

export const jwtUtils = {
  createToken,
  verifyToken,
};

export const userInclude = {
  student: {
    select: {
      id: true,
      studentId: true,
      admissionSession: true,
      discipline: { select: { name: true, id: true } },
    },
  },
  teacher: {
    select: {
      id: true,
      employeeOId: true,
      discipline: { select: { name: true, id: true } },
      school: { select: { name: true } },
    },
  },
  // For the permissions of deans and heads: read them from req.user
  schoolAsDean: { select: { id: true } },
  disciplineAsHead: { select: { id: true } },
  staffProfile: {
    select: {
      id: true,
      employeeNumber: true,
      discipline: { select: { name: true, id: true } },
      school: { select: { name: true } },
    },
  },
};

// Build the token data from the user (used by both login and refresh)
export const getPayload = (user: any) => {
  if (user.role === UserRole.STUDENT && user.student) {
    return {
      id: user.id,
      sid: user.student.id,
      uid: user.uid,
      name: user.name,
      role: user.role,
      discipline: user.student.discipline.name,
      disciplineId: user.student.discipline.id,
      admissionSession: user.student.admissionSession,
      accessList: user.accessList as AccessList[],
    };
  }
  if (user.role === UserRole.SUPER_ADMIN) {
    return {
      id: user.id,
      uid: user.uid,
      name: user.name,
      role: user.role,
      accessList: user.accessList as AccessList[],
    };
  }

  if (user.role === UserRole.STAFF && user.staffProfile) {
    return {
      id: user.id,
      staffId: user.staffProfile.id,
      uid: user.staffProfile.employeeNumber,
      name: user.name,
      email: user.email,
      role: user.role,
      discipline: user.staffProfile.discipline.name,
      disciplineId: user.staffProfile.discipline.id,
      school: user.staffProfile.school.name,
      accessList: user.accessList,
    };
  }

  if (user.role === UserRole.TEACHER && user.teacher) {
    return {
      id: user.id,
      tid: user.teacher.id,
      uid: user.teacher.employeeOId,
      name: user.name,
      email: user.email,
      role: user.role,
      discipline: user.teacher.discipline.name,
      disciplineId: user.teacher.discipline.id,
      school: user.teacher.school.name,
      deanOfSchoolId: user.schoolAsDean?.id as string | undefined,
      headOfDisciplineId: user.disciplineAsHead?.id as string | undefined,
      accessList: user.accessList,
    };
  }

  throw AppError.forbidden("This account cannot log in");
};

/**
 * Tokens from before tokenVersion existed have no `tv`. They count as 0, so
 * nobody is logged out by the update itself.
 */
export const isTokenCurrent = (
  token: JwtPayload,
  user: { tokenVersion: number },
) => (token.tv ?? 0) === user.tokenVersion;

/** The two tokens of one login. `user` is loaded with `userInclude` */
export const makeAccessToken = (user: any) =>
  jwtUtils.createToken(
    { ...getPayload(user), tv: user.tokenVersion },
    config.jwt_access_secret,
    config.jwt_access_expires_in as SignOptions,
  );

export const makeAuthTokens = (user: any) => ({
  accessToken: makeAccessToken(user),
  refreshToken: jwtUtils.createToken(
    { ...getPayload(user), tv: user.tokenVersion },
    config.jwt_refresh_secret,
    config.jwt_refresh_expires_in as SignOptions,
  ),
});
