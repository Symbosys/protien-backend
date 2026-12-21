import "dotenv/config";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../../generated/prisma/client.js";

const createPrismaClient = (): PrismaClient => {
  const adapter = new PrismaMariaDb(
    {
      host: process.env.DATABASE_HOST,
      port: Number(process.env.DATABASE_PORT) || 3306,
      user: process.env.DATABASE_USER,
      password: process.env.DATABASE_PASSWORD,
      database: process.env.DATABASE_NAME,
      connectionLimit: 5,
      minimumIdle: 1,
      connectTimeout: 5000,
      acquireTimeout: 10000,
      initializationTimeout: 5000,
      idleTimeout: 1800,
    },
    {
      useTextProtocol: true,
    }
  );

  return new PrismaClient({
    adapter,
    transactionOptions: {
      maxWait: 10000,
      timeout: 15000,
    },
  });
};

const globalForPrisma = globalThis as unknown as {
  __prisma?: PrismaClient;
};

// Always reuse a single PrismaClient + MariaDB pool across the entire process
const prisma = globalForPrisma.__prisma ?? createPrismaClient();
globalForPrisma.__prisma = prisma;

export default prisma;
