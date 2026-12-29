import { Bus } from "../../../generated/prisma/client";
import { emitToRooms } from "../../socket/socket.emitter";

/** One room per bus, and one for the people who watch the whole fleet */
export const BUS_ROOM = (id: string) => `bus:${id}`;
export const ALL_BUSES_ROOM = "buses:all";

type LiveFields = Pick<
  Bus,
  | "id"
  | "busId"
  | "isTrackingActive"
  | "lastLatitude"
  | "lastLongitude"
  | "lastSpeed"
  | "lastHeading"
  | "lastUpdatedAt"
>;

/** What a viewer needs to move the marker. Nothing about the bus staff or the phone */
export const toLivePayload = (bus: LiveFields) => ({
  id: bus.id,
  busId: bus.busId,
  isTrackingActive: bus.isTrackingActive,
  latitude: bus.lastLatitude,
  longitude: bus.lastLongitude,
  speed: bus.lastSpeed,
  heading: bus.lastHeading,
  updatedAt: bus.lastUpdatedAt,
});

/** Sharing was started or stopped, or the position changed. Only after the write has committed */
export const announceBusLive = (bus: LiveFields, event: "bus:location" | "bus:status") =>
  void emitToRooms([BUS_ROOM(bus.id), ALL_BUSES_ROOM], event, toLivePayload(bus));
