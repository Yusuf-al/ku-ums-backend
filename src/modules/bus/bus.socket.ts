import type { Server, Socket } from "socket.io";
import { UserRole } from "../../../generated/prisma/client";
import { prisma } from "../../lib/prisma";
import { onSafe } from "../../socket/onSafe";
import { ALL_BUSES_ROOM, BUS_ROOM } from "./bus.live";

type Ack = (response: { success: boolean; message?: string }) => void;

const reply = (ack: unknown, response: { success: boolean; message?: string }) => {
  if (typeof ack === "function") (ack as Ack)(response);
};

/**
 * Students and teachers (the mobile app) subscribe to the position of one bus, or of all of them.
 * The positions themselves are posted over REST by the bus phone (bus.routes.ts) and pushed here
 * after the database write, so a host that cannot keep sockets open still works (the app polls).
 */
export const registerBusEvents = (_io: Server, socket: Socket) => {
  const role = socket.data.user?.role;
  const mayWatch = role === UserRole.STUDENT || role === UserRole.TEACHER;

  onSafe(socket, "bus:subscribe", async (payload: { id?: string } | undefined, ack?: unknown) => {
    if (!mayWatch) return reply(ack, { success: false, message: "Not allowed" });

    const id = typeof payload?.id === "string" ? payload.id : "";
    if (!id) {
      await socket.join(ALL_BUSES_ROOM);
      return reply(ack, { success: true });
    }

    const bus = await prisma.bus.findFirst({ where: { id, isActive: true }, select: { id: true } });
    if (!bus) return reply(ack, { success: false, message: "Bus not found" });
    await socket.join(BUS_ROOM(bus.id));
    reply(ack, { success: true });
  });

  onSafe(socket, "bus:unsubscribe", async (payload: { id?: string } | undefined, ack?: unknown) => {
    const id = typeof payload?.id === "string" ? payload.id : "";
    await socket.leave(id ? BUS_ROOM(id) : ALL_BUSES_ROOM);
    reply(ack, { success: true });
  });
};
