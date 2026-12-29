import { z } from "zod";
import { BusDeviceStatus } from "../../../generated/prisma/client";

const text = (label: string, min: number, max: number) =>
  z
    .string(`${label} is required`)
    .trim()
    .min(min, `${label} must be at least ${min} characters`)
    .max(max, `${label} cannot exceed ${max} characters`);

const phone = (label: string) =>
  z
    .string(`${label} is required`)
    .trim()
    .regex(/^\+?[0-9][0-9\s-]{5,18}$/, `${label} is not a valid phone number`);

/** Optional second person: both the name and the phone, or neither */
const optionalText = (label: string, max: number) =>
  z
    .string(`${label} must be text`)
    .trim()
    .max(max, `${label} cannot exceed ${max} characters`)
    .nullish()
    .transform((value) => value || null);

const optionalPhone = (label: string) =>
  z
    .string(`${label} must be text`)
    .trim()
    .regex(/^\+?[0-9][0-9\s-]{5,18}$/, `${label} is not a valid phone number`)
    .nullish()
    .or(z.literal("").transform(() => null))
    .transform((value) => value || null);

const busId = z
  .string("Bus ID is required")
  .trim()
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9_-]{1,29}$/,
    "Bus ID can have letters, digits, - and _ (2 to 30 characters), e.g. BUS-01",
  )
  .transform((value) => value.toUpperCase());

const passkey = z
  .string("Passkey is required")
  .min(4, "Passkey must be at least 4 characters")
  .max(32, "Passkey cannot exceed 32 characters")
  .refine((value) => value.trim() === value, "Passkey cannot start or end with a space");

const busShape = {
  busId,
  registrationNumber: text("Registration number", 3, 40),
  route: text("Route", 3, 300),
  driverOneName: text("Driver name", 2, 100),
  driverOnePhone: phone("Driver phone"),
  driverTwoName: optionalText("Second driver name", 100),
  driverTwoPhone: optionalPhone("Second driver phone"),
  staffOneName: text("Staff name", 2, 100),
  staffOnePhone: phone("Staff phone"),
  staffTwoName: optionalText("Second staff name", 100),
  staffTwoPhone: optionalPhone("Second staff phone"),
};

type Pair = {
  driverTwoName?: string | null;
  driverTwoPhone?: string | null;
  staffTwoName?: string | null;
  staffTwoPhone?: string | null;
};

/** A second driver / staff member needs a name and a phone */
const pairsComplete = (data: Pair) =>
  !!data.driverTwoName === !!data.driverTwoPhone &&
  !!data.staffTwoName === !!data.staffTwoPhone;

const PAIR_MESSAGE =
  "Enter both the name and the phone of the second driver / staff member, or neither";

const createBusValidationSchema = z
  .object({ ...busShape, passkey })
  .refine(pairsComplete, { message: PAIR_MESSAGE });

const updateBusValidationSchema = z
  .object({
    ...busShape,
    // Empty = keep the current passkey
    passkey: z
      .union([passkey, z.literal("")])
      .optional()
      .transform((value) => value || undefined),
  })
  .refine(pairsComplete, { message: PAIR_MESSAGE });

const setActiveValidationSchema = z.object({
  isActive: z.boolean("Choose active or inactive"),
});

const deviceId = z
  .string("Device ID is required")
  .trim()
  .min(8, "Device ID is too short")
  .max(128, "Device ID is too long")
  .regex(/^[A-Za-z0-9._:-]+$/, "Device ID has invalid characters");

const busLoginValidationSchema = z.object({
  identifier: text("Bus ID or registration number", 2, 40),
  passkey: z.string("Passkey is required").min(1, "Passkey is required").max(64),
  deviceUniqueId: deviceId,
  deviceName: z
    .string()
    .trim()
    .max(100)
    .optional()
    .transform((value) => value || undefined),
});

const finite = (label: string, min: number, max: number) =>
  z.number(`${label} must be a number`).min(min, `${label} is out of range`).max(max, `${label} is out of range`);

const locationValidationSchema = z.object({
  latitude: finite("Latitude", -90, 90),
  longitude: finite("Longitude", -180, 180),
  speed: finite("Speed", 0, 100).nullish().transform((v) => v ?? undefined),
  heading: finite("Heading", 0, 360).nullish().transform((v) => v ?? undefined),
});

export const busDeviceStatuses = Object.values(BusDeviceStatus);

export const busValidations = {
  createBusValidationSchema,
  updateBusValidationSchema,
  setActiveValidationSchema,
  busLoginValidationSchema,
  locationValidationSchema,
};
