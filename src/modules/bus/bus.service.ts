import bcrypt from "bcryptjs";
import httpStatus from "http-status";
import {
  Bus,
  BusDeviceStatus,
  Prisma,
} from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import config from "../../config";
import {
  buildPaginationMeta,
  calculatePagination,
} from "../../utils/paginationHelper";
import { announceBusLive } from "./bus.live";
import {
  IBusLogin,
  IBusQuery,
  ILocationUpdate,
} from "./bus.interface";
import { signBusToken } from "./bus.token";

const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;
/** A phone that sends every second is not asked to wait for the database every second */
const MIN_LOCATION_GAP_MS = 1000;
/** A bus that has not reported for this long is shown as offline */
export const LIVE_WINDOW_MS = 2 * 60 * 1000;

/** Compared when the bus does not exist, so that "no such bus" takes as long as "wrong passkey" */
const DUMMY_HASH = "$2b$10$acE3ZbHTkdmoWAlqIuokTO.R.SuykvII8tZeymXbA2fm1.6qt8Tiu";

const hashPasskey = (passkey: string) =>
  bcrypt.hash(passkey, Number(config.bcrypt_salt_round));

const normalizeRegistration = (value: string) => value.trim().replace(/\s+/g, " ");

// ---------- what leaves the server ----------

/** For the SUPER_ADMIN. Never the passkey hash or the failed-attempt counters */
const toAdminBus = ({
  passkey: _passkey,
  failedLoginAttempts,
  lockedUntil,
  ...bus
}: Bus) => ({
  ...bus,
  isLocked: !!lockedUntil && lockedUntil > new Date(),
  lockedUntil,
  failedLoginAttempts,
});

/** For students and teachers: where the bus is, nothing about its people or phone */
const toPublicBus = (bus: Bus) => ({
  id: bus.id,
  busId: bus.busId,
  registrationNumber: bus.registrationNumber,
  route: bus.route,
  isTrackingActive: bus.isTrackingActive,
  latitude: bus.lastLatitude,
  longitude: bus.lastLongitude,
  speed: bus.lastSpeed,
  heading: bus.lastHeading,
  updatedAt: bus.lastUpdatedAt,
});

const uniqueViolation = (error: unknown) => {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    const target = String((error.meta as { target?: unknown })?.target ?? "");
    return target.includes("registrationNumber")
      ? AppError.conflict("A bus with this registration number already exists")
      : AppError.conflict("A bus with this Bus ID already exists");
  }
  return error;
};

const findBus = async (id: string) => {
  const bus = await prisma.bus.findUnique({ where: { id } });
  if (!bus) throw AppError.notFound("Bus not found");
  return bus;
};

// ---------- SUPER_ADMIN ----------

const createBus = async (
  payload: Omit<Prisma.BusCreateInput, "passkey"> & { passkey: string },
) => {
  const passkey = await hashPasskey(payload.passkey);
  try {
    const bus = await prisma.bus.create({ data: { ...payload, passkey } });
    return toAdminBus(bus);
  } catch (error) {
    throw uniqueViolation(error);
  }
};

const getBuses = async (query: IBusQuery) => {
  const { page, limit, skip } = calculatePagination(query);
  const search = query.searchTerm?.trim();

  const where: Prisma.BusWhereInput = {
    ...(query.pending === "true" && {
      deviceStatus: BusDeviceStatus.PENDING_APPROVAL,
    }),
    ...(query.deviceStatus &&
      query.deviceStatus in BusDeviceStatus && {
        deviceStatus: query.deviceStatus as BusDeviceStatus,
      }),
    ...(query.isActive === "true" && { isActive: true }),
    ...(query.isActive === "false" && { isActive: false }),
    ...(search && {
      OR: [
        { busId: { contains: search, mode: "insensitive" } },
        { registrationNumber: { contains: search, mode: "insensitive" } },
        { route: { contains: search, mode: "insensitive" } },
        { driverOneName: { contains: search, mode: "insensitive" } },
      ],
    }),
  };

  const [data, total, pendingCount] = await Promise.all([
    prisma.bus.findMany({
      where,
      // Waiting requests first, then by Bus ID
      orderBy: [{ pendingRequestedAt: { sort: "asc", nulls: "last" } }, { busId: "asc" }],
      skip,
      take: limit,
    }),
    prisma.bus.count({ where }),
    prisma.bus.count({ where: { deviceStatus: BusDeviceStatus.PENDING_APPROVAL } }),
  ]);

  return {
    data: data.map(toAdminBus),
    pendingCount,
    meta: buildPaginationMeta(total, { page, limit }),
  };
};

const getBusById = async (id: string) => toAdminBus(await findBus(id));

const updateBus = async (
  id: string,
  { passkey, ...payload }: Omit<Prisma.BusUpdateInput, "passkey"> & { passkey?: string },
) => {
  await findBus(id);
  try {
    const bus = await prisma.bus.update({
      where: { id },
      data: {
        ...payload,
        // A new passkey also ends a lock, so the driver can try again
        ...(passkey && {
          passkey: await hashPasskey(passkey),
          failedLoginAttempts: 0,
          lockedUntil: null,
        }),
      },
    });
    return toAdminBus(bus);
  } catch (error) {
    throw uniqueViolation(error);
  }
};

/** Deactivating also stops the sharing: nobody should see a bus that is out of service move */
const setActive = async (id: string, isActive: boolean) => {
  await findBus(id);
  const bus = await prisma.bus.update({
    where: { id },
    data: isActive ? { isActive } : { isActive, isTrackingActive: false },
  });
  if (!isActive) announceBusLive(bus, "bus:status");
  return toAdminBus(bus);
};

const approveDevice = async (id: string) => {
  const bus = await findBus(id);
  if (bus.deviceStatus !== BusDeviceStatus.PENDING_APPROVAL || !bus.pendingDeviceId) {
    throw AppError.conflict("There is no device request to approve for this bus");
  }
  try {
    const approved = await prisma.bus.update({
      where: { id },
      data: {
        deviceUniqueId: bus.pendingDeviceId,
        deviceStatus: BusDeviceStatus.APPROVED,
        deviceApprovedAt: new Date(),
        pendingDeviceId: null,
        pendingDeviceName: null,
        pendingRequestedAt: null,
      },
    });
    return toAdminBus(approved);
  } catch (error) {
    // The same phone is already the approved phone of another bus
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw AppError.conflict(
        "This phone is already approved for another bus. Reset that bus first",
      );
    }
    throw error;
  }
};

/** Blocks the approved phone. It stays on record, and nobody can sign in until a reset */
const revokeDevice = async (id: string) => {
  const bus = await findBus(id);
  if (bus.deviceStatus !== BusDeviceStatus.APPROVED) {
    throw AppError.conflict("Only an approved device can be revoked");
  }
  const revoked = await prisma.bus.update({
    where: { id },
    data: { deviceStatus: BusDeviceStatus.REVOKED, isTrackingActive: false },
  });
  announceBusLive(revoked, "bus:status");
  return toAdminBus(revoked);
};

/**
 * Clears the binding (a phone was lost or replaced, or a request is to be dropped). The next
 * login from any phone becomes a new request.
 */
const resetDevice = async (id: string) => {
  await findBus(id);
  const bus = await prisma.bus.update({
    where: { id },
    data: {
      deviceUniqueId: null,
      deviceStatus: BusDeviceStatus.UNBOUND,
      deviceApprovedAt: null,
      pendingDeviceId: null,
      pendingDeviceName: null,
      pendingRequestedAt: null,
      isTrackingActive: false,
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
  });
  announceBusLive(bus, "bus:status");
  return toAdminBus(bus);
};

// ---------- bus staff ----------

const BAD_LOGIN = "Invalid Bus ID or passkey";

const login = async ({ identifier, passkey, deviceUniqueId, deviceName }: IBusLogin) => {
  const bus = await prisma.bus.findFirst({
    where: {
      OR: [
        { busId: { equals: identifier.trim(), mode: "insensitive" } },
        {
          registrationNumber: {
            equals: normalizeRegistration(identifier),
            mode: "insensitive",
          },
        },
      ],
    },
  });

  // The same answer for "no such bus" and "wrong passkey"
  if (!bus) {
    await bcrypt.compare(passkey, DUMMY_HASH); // same time as a real check
    throw AppError.unauthorized(BAD_LOGIN);
  }

  if (bus.lockedUntil && bus.lockedUntil > new Date()) {
    throw new AppError(
      httpStatus.TOO_MANY_REQUESTS,
      "Too many wrong passkeys. Try again in a few minutes",
    );
  }

  if (!(await bcrypt.compare(passkey, bus.passkey))) {
    const attempts = bus.failedLoginAttempts + 1;
    await prisma.bus.update({
      where: { id: bus.id },
      data:
        attempts >= MAX_FAILED_LOGINS
          ? {
              failedLoginAttempts: 0,
              lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000),
            }
          : { failedLoginAttempts: attempts },
    });
    throw AppError.unauthorized(BAD_LOGIN);
  }

  if (!bus.isActive) {
    throw AppError.forbidden("This bus is deactivated. Contact the transport office");
  }

  const summary = {
    id: bus.id,
    busId: bus.busId,
    registrationNumber: bus.registrationNumber,
    route: bus.route,
    isTrackingActive: bus.isTrackingActive,
  };
  const signedIn = { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() };

  switch (bus.deviceStatus) {
    case BusDeviceStatus.APPROVED: {
      if (bus.deviceUniqueId !== deviceUniqueId) {
        throw AppError.forbidden(
          "This bus is bound to another phone. Ask the transport office to reset it",
        );
      }
      await prisma.bus.update({ where: { id: bus.id }, data: signedIn });
      return {
        status: BusDeviceStatus.APPROVED,
        token: signBusToken(bus.id, deviceUniqueId),
        bus: summary,
      };
    }

    case BusDeviceStatus.REVOKED:
      throw AppError.forbidden(
        "This phone was blocked. Ask the transport office to reset the bus",
      );

    case BusDeviceStatus.PENDING_APPROVAL: {
      if (bus.pendingDeviceId !== deviceUniqueId) {
        throw AppError.forbidden(
          "Another phone is already waiting for approval for this bus",
        );
      }
      await prisma.bus.update({ where: { id: bus.id }, data: signedIn });
      // A token without a bound phone is useless for sharing, but it lets the app ask again
      return { status: BusDeviceStatus.PENDING_APPROVAL, token: null, bus: summary };
    }

    default: {
      // UNBOUND: the first phone asks for approval. It cannot share anything yet
      const claimed = await prisma.bus.updateMany({
        where: { id: bus.id, deviceStatus: BusDeviceStatus.UNBOUND },
        data: {
          ...signedIn,
          deviceStatus: BusDeviceStatus.PENDING_APPROVAL,
          pendingDeviceId: deviceUniqueId,
          pendingDeviceName: deviceName ?? null,
          pendingRequestedAt: new Date(),
        },
      });
      if (!claimed.count) {
        throw AppError.conflict("Another phone has just asked for approval. Try again");
      }
      return { status: BusDeviceStatus.PENDING_APPROVAL, token: null, bus: summary };
    }
  }
};

const startTracking = async (id: string) => {
  const bus = await prisma.bus.update({
    where: { id },
    data: { isTrackingActive: true },
  });
  announceBusLive(bus, "bus:status");
  return { isTrackingActive: true };
};

const stopTracking = async (id: string) => {
  const bus = await prisma.bus.update({
    where: { id },
    data: { isTrackingActive: false },
  });
  announceBusLive(bus, "bus:status");
  return { isTrackingActive: false };
};

const updateLocation = async (id: string, { latitude, longitude, speed, heading }: ILocationUpdate) => {
  const current = await findBus(id);
  if (!current.isTrackingActive) {
    throw AppError.conflict("Start sharing the location first");
  }
  if (
    current.lastUpdatedAt &&
    Date.now() - current.lastUpdatedAt.getTime() < MIN_LOCATION_GAP_MS
  ) {
    return { accepted: false };
  }

  const bus = await prisma.bus.update({
    where: { id },
    data: {
      lastLatitude: latitude,
      lastLongitude: longitude,
      lastSpeed: speed ?? null,
      lastHeading: heading ?? null,
      lastUpdatedAt: new Date(),
    },
  });
  announceBusLive(bus, "bus:location");
  return { accepted: true };
};

/** The bus app asks for it to show the state (sharing or not, waiting for approval) */
const getMe = async (id: string) => {
  const bus = await findBus(id);
  return {
    id: bus.id,
    busId: bus.busId,
    registrationNumber: bus.registrationNumber,
    route: bus.route,
    deviceStatus: bus.deviceStatus,
    isTrackingActive: bus.isTrackingActive,
    lastUpdatedAt: bus.lastUpdatedAt,
  };
};

// ---------- students and teachers (read only) ----------

const getTrackableBuses = async () => {
  const buses = await prisma.bus.findMany({
    where: { isActive: true },
    orderBy: { busId: "asc" },
  });
  return { serverTime: new Date(), liveWindowMs: LIVE_WINDOW_MS, data: buses.map(toPublicBus) };
};

const getTrackableBus = async (id: string) => {
  const bus = await prisma.bus.findFirst({ where: { id, isActive: true } });
  if (!bus) throw AppError.notFound("Bus not found");
  return { serverTime: new Date(), liveWindowMs: LIVE_WINDOW_MS, bus: toPublicBus(bus) };
};

export const busServices = {
  createBus,
  getBuses,
  getBusById,
  updateBus,
  setActive,
  approveDevice,
  revokeDevice,
  resetDevice,
  login,
  startTracking,
  stopTracking,
  updateLocation,
  getMe,
  getTrackableBuses,
  getTrackableBus,
};
