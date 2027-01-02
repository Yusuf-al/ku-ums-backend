import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";

import config from "../config";
import { PrismaClient } from "../../generated/prisma/client";

const connectionString = `${config.db_url}`;

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({
  adapter,
  // Prisma's own limit of 5 seconds is too short when the database is far from the server
  transactionOptions: { maxWait: 10_000, timeout: 30_000 },
});

export { prisma };
