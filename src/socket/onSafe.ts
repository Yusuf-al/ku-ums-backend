import type { Socket } from "socket.io";

/**
 * socket.on for async handlers. An error that leaves one of them would stop the
 * whole server, and what a client sends can be anything.
 */
export const onSafe = <Args extends unknown[]>(
  socket: Socket,
  event: string,
  handler: (...args: Args) => Promise<unknown>,
) => {
  socket.on(event, async (...args: unknown[]) => {
    try {
      await handler(...(args as Args));
    } catch (error) {
      console.error(`Socket event "${event}" failed:`, error);
    }
  });
};
