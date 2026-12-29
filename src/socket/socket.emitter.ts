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
