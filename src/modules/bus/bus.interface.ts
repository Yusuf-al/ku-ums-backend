import { Bus } from "../../../generated/prisma/client";

export interface IBusQuery {
  page?: number;
  limit?: number;
  searchTerm?: string;
  deviceStatus?: string;
  isActive?: string;
  /** "true": only the buses that wait for a device decision */
  pending?: string;
}

/** What the bus staff app sends to log in. `deviceUniqueId` identifies the phone */
export interface IBusLogin {
  identifier: string;
  passkey: string;
  deviceUniqueId: string;
  deviceName?: string;
}

export interface ILocationUpdate {
  latitude: number;
  longitude: number;
  speed?: number;
  heading?: number;
}

/** The claims of a bus token: not a user token, it is signed with another secret */
export interface IBusTokenPayload {
  sub: string;
  typ: "bus";
  dev: string;
}

/** req.bus, set by busAuth() from the database, never from the token alone */
export type IAuthenticatedBus = Pick<
  Bus,
  "id" | "busId" | "registrationNumber" | "route" | "deviceUniqueId"
>;
