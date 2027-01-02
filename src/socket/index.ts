import { Server } from "socket.io";
import type { Server as HttpServer } from "http";
import { socketAuth } from "./socket.auth";
import { isAllowedOrigin } from "../utils/allowedOrigins";
import { setSocketServer } from "./socket.emitter";
import { registerCourseChatEvents } from "../modules/courseChat/courseChat.socket";
import { registerBusEvents } from "../modules/bus/bus.socket";

let io: Server;

export const initializeSocket = (httpServer: HttpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
      credentials: true,
    },
    // Browsers do not apply CORS to websockets, so the server checks it itself
    allowRequest: (req, callback) =>
      callback(null, isAllowedOrigin(req.headers.origin, req.headers.host)),
    transports: ["websocket", "polling"],
  });

  setSocketServer(io);

  // Register authentication middleware
  io.use(socketAuth);

  io.on("connection", (socket) => {
    const user = socket.data.user;

    if (user?.id) {
      socket.join(`user:${user.id}`);
    }

    registerCourseChatEvents(io, socket);
    registerBusEvents(io, socket);
  });

  return io;
};
