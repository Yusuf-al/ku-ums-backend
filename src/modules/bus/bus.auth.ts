import { NextFunction, Request, Response } from "express";
import { BusDeviceStatus } from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { catchAsync } from "../../utils/catchAsync";
import { verifyBusToken } from "./bus.token";

/**
 * Bus staff only (a bus token, not a user token). On every request the bus is read from the
 * database and the phone is compared with the one the SUPER_ADMIN approved, so deactivating a bus,
 * revoking or resetting its phone stops it immediately, even with a valid token.
 * A phone that waits for approval has no token at all, so there is no half-signed-in state here.
 */
export const busAuth = () =>
  catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;
    if (!token) throw AppError.unauthorized("Bus staff sign-in is required");

    const claims = verifyBusToken(token);
    if (!claims) throw AppError.unauthorized("Invalid or expired bus token");

    const bus = await prisma.bus.findUnique({
      where: { id: claims.sub },
      select: {
        id: true,
        busId: true,
        registrationNumber: true,
        route: true,
        isActive: true,
        deviceStatus: true,
        deviceUniqueId: true,
      },
    });
    if (!bus) throw AppError.unauthorized("This bus no longer exists");
    if (!bus.isActive) throw AppError.forbidden("This bus is deactivated");

    // The phone is sent with every request, and has to be the approved one
    const sentDevice = req.headers["x-device-id"];
    const device = Array.isArray(sentDevice) ? sentDevice[0] : sentDevice;
    const approved =
      bus.deviceStatus === BusDeviceStatus.APPROVED &&
      !!bus.deviceUniqueId &&
      bus.deviceUniqueId === claims.dev &&
      device === bus.deviceUniqueId;

    if (!approved) {
      throw AppError.forbidden(
        "This phone is not approved for this bus. Contact the transport office",
      );
    }

    req.bus = {
      id: bus.id,
      busId: bus.busId,
      registrationNumber: bus.registrationNumber,
      route: bus.route,
      deviceUniqueId: bus.deviceUniqueId,
    };
    next();
  });
