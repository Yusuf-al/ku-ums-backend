import { randomUUID } from "crypto";
import type { Server, Socket } from "socket.io";
import { redisClient } from "../lib/redis";

/**
 * On Vercel two users can be connected to two different server instances, and a
 * REST request can reach a third one. So every event goes to the sockets of this
 * instance directly, and to the other instances through Redis.
 * Without Redis everything still works, but only within one instance.
 */
const CHANNEL = "ums:socket-events";
const INSTANCE_ID = randomUUID();

type RemoteEvent = { from: string } & (
  | { kind: "emit"; rooms: string[]; event: string; payload?: unknown }
  | { kind: "disconnect"; rooms: string[] }
);

type OutgoingEvent = RemoteEvent extends infer E
  ? E extends RemoteEvent
    ? Omit<E, "from">
    : never
  : never;

let io: Server | null = null;

export const setSocketServer = (server: Server) => {
  io = server;
};

const publish = async (event: OutgoingEvent) => {
  // Not ready: skip it. A queued command would hold up the request
  if (!redisClient.isReady) return;

  try {
    await redisClient.publish(
      CHANNEL,
      JSON.stringify({ ...event, from: INSTANCE_ID }),
    );
  } catch (error) {
    // The message is already saved, and the clients also sync over REST
    console.error("Socket event was not shared:", error);
  }
};

const receive = (raw: string) => {
  try {
    const message = JSON.parse(raw) as RemoteEvent;
    if (!io || message.from === INSTANCE_ID || !message.rooms.length) return;

    if (message.kind === "disconnect") {
      io.in(message.rooms).disconnectSockets(true);
    } else if (message.payload === undefined) {
      io.to(message.rooms).emit(message.event);
    } else {
      io.to(message.rooms).emit(message.event, message.payload);
    }
  } catch (error) {
    console.error("Socket event could not be read:", error);
  }
};

/** Listens to the other instances. A subscribed Redis connection can do nothing else, so it is a second one. */
export const connectSocketEvents = async () => {
  const subscriber = redisClient.duplicate();
  subscriber.on("error", (error) =>
    console.error("Redis subscriber error:", error),
  );
  await subscriber.connect();
  await subscriber.subscribe(CHANNEL, receive);
};

/**
 * To named rooms, with a payload, e.g. a course chat or the viewers of one bus.
 * With `sender`, that one socket is skipped. In a REST request, await it: Vercel
 * can pause the server as soon as the response is sent.
 */
export const emitToRooms = async (
  rooms: string[],
  event: string,
  payload?: unknown,
  sender?: Socket,
) => {
  if (!io || !rooms.length) return;

  const target = sender ? sender.to(rooms) : io.to(rooms);
  if (payload === undefined) target.emit(event);
  else target.emit(event, payload);

  await publish({ kind: "emit", rooms, event, payload });
};

/** For services outside the socket handlers. Every user has their own room. */
export const emitToUsers = (userIds: string[], event: string, payload?: unknown) =>
  emitToRooms(
    userIds.map((id) => `user:${id}`),
    event,
    payload,
  );

/** Closes the open connections of a user whose tokens are no longer valid. */
export const disconnectUser = (userId: string) => {
  const rooms = [`user:${userId}`];
  io?.in(rooms).disconnectSockets(true);
  return publish({ kind: "disconnect", rooms });
};
