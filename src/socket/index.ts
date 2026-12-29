import { Server } from "socket.io";
import type { Server as HttpServer } from "http";
import { socketAuth } from "./socket.auth";
import { setSocketServer } from "./socket.emitter";
import { registerCourseChatEvents } from "../modules/courseChat/courseChat.socket";
import { registerBusEvents } from "../modules/bus/bus.socket";

let io: Server;

export const initializeSocket = (httpServer: HttpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL?.split(",").map((url) => url.trim()),
      credentials: true,
    },
    transports: ["websocket", "polling"],
  });

  setSocketServer(io);

  // Register authentication middleware
  io.use(socketAuth);

  io.on("connection", (socket) => {
    const user = socket.data.user;

    console.log("Socket connected:", user?.id);

    if (user?.id) {
      socket.join(`user:${user.id}`);
    }

    registerCourseChatEvents(io, socket);
    registerBusEvents(io, socket);

    socket.on("disconnect", (reason) => {
      console.log("Socket disconnected:", reason);
    });
  });

  return io;
};
