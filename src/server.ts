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

const PORT = config.port;

async function main() {
  try {
    await prisma.$connect();
    console.log("Database connected");

    await seedDatabase();
    await seedCourses();
    await seedAcademicBuildings();
    // Extra content only: a failure must never keep the API offline
    await seedHandbook().catch((error) =>
      console.error("Handbook seed failed:", error),
    );

    await redisClient.connect();
    console.log("Redis connected");

    await transpoter.verify();
    console.log("Nodemailer connected");

    const httpServer = http.createServer(app);

    initializeSocket(httpServer);

    httpServer.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error(error);

    await prisma.$disconnect();

    process.exit(1);
  }
}

main();
