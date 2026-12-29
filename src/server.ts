import "dotenv/config";
import http from "http";
import app from "./app";
import { initializeSocket } from "./socket";
import config from "./config";
import { prisma } from "./lib/prisma";
import { redisClient } from "./lib/redis";
import { transpoter } from "./lib/nodemailer";
import { seedAll } from "./utils/seedAll";
import { runStep } from "./utils/startup";
import { connectSocketEvents } from "./socket/socket.emitter";

const PORT = config.port;

const httpServer = http.createServer(app);

initializeSocket(httpServer);

// First of all: Vercel stops a server that does not listen within 5 seconds
httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

async function connectServices() {
  // OTP codes and emails. Chat and bus events also travel through Redis
  void runStep("redis", () => redisClient.connect());
  void runStep("socketEvents", connectSocketEvents);
  void runStep("mail", () => transpoter.verify());

  // $connect() alone says nothing: the pg adapter connects on the first query
  await runStep("database", () => prisma.$queryRaw`SELECT 1`);

  // Vercel pauses the server between requests, also halfway through a seed.
  // For the live database, run "npm run seed" on your own computer.
  if (process.env.VERCEL) return;

  await runStep("seed", seedAll);
}

void connectServices();
