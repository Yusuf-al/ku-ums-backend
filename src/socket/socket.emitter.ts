import type { Server } from "socket.io";

let io: Server | null = null;

export const setSocketServer = (server: Server) => {
  io = server;
};

/** For services outside the socket handlers. Every user has their own room. */
export const emitToUsers = (userIds: string[], event: string) => {
  if (!io || !userIds.length) return;
  io.to(userIds.map((id) => `user:${id}`)).emit(event);
};

/** Closes the open connections of a user whose tokens are no longer valid. */
export const disconnectUser = (userId: string) => {
  io?.in(`user:${userId}`).disconnectSockets(true);
};

/** To named rooms, with a payload, e.g. the viewers of one bus. */
export const emitToRooms = (rooms: string[], event: string, payload: unknown) => {
  if (!io || !rooms.length) return;
  io.to(rooms).emit(event, payload);
};
