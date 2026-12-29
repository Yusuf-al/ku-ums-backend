import jwt from "jsonwebtoken";
import config from "../../config";
import { IBusTokenPayload } from "./bus.interface";

// A bus token must never be accepted as a user token, or the other way round: it is signed with
// its own secret, derived from the access secret so that no new environment variable is needed.
// (Set JWT_BUS_SECRET to use a separate one.)
const secret = () =>
  process.env.JWT_BUS_SECRET || `${config.jwt_access_secret}:bus-staff`;

export const BUS_TOKEN_EXPIRES_IN = "7d";

export const signBusToken = (busId: string, deviceUniqueId: string) =>
  jwt.sign({ sub: busId, typ: "bus", dev: deviceUniqueId }, secret(), {
    expiresIn: BUS_TOKEN_EXPIRES_IN,
  });

export const verifyBusToken = (token: string): IBusTokenPayload | null => {
  try {
    const payload = jwt.verify(token, secret());
    if (
      typeof payload === "object" &&
      payload.typ === "bus" &&
      typeof payload.sub === "string" &&
      typeof payload.dev === "string"
    ) {
      return payload as unknown as IBusTokenPayload;
    }
    return null;
  } catch {
    return null;
  }
};
