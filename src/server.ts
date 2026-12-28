import "dotenv/config";
import http from "http";
import app from "./app";
import { initializeSocket } from "./socket";
import config from "./config";
import { prisma } from "./lib/prisma";
import { redisClient } from "./lib/redis";
import { transpoter } from "./lib/nodemailer";
import { seedDatabase } from "./utils/seedData";
import { seedCourses } from "./utils/seedCourse";
import { seedAcademicBuildings } from "./utils/seedClass";
import { seedHandbook } from "./utils/seedHandbook";
import { runStep } from "./utils/startup";

const PORT = config.port;

async function main() {
  // $connect() alone says nothing: the pg adapter connects on the first query
  await runStep("database", () => prisma.$queryRaw`SELECT 1`);
  await runStep("seedData", seedDatabase);
  await runStep("seedCourses", seedCourses);
  await runStep("seedBuildings", seedAcademicBuildings);
  await runStep("seedHandbook", seedHandbook);

  // Only OTP codes and emails need these two, so nobody waits for them
  void runStep("redis", () => redisClient.connect());
  void runStep("mail", () => transpoter.verify());

  const httpServer = http.createServer(app);

  initializeSocket(httpServer);

  httpServer.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

main();
