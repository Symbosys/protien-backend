import "dotenv/config";
import { AsyncLocalStorage } from "node:async_hooks";
import type { NextFunction, Request, Response } from "express";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../../generated/prisma/client.js";

const createPrismaClient = () => {
  const adapter = new PrismaMariaDb(
    {
      host: process.env.DATABASE_HOST,
      user: process.env.DATABASE_USER,
      password: process.env.DATABASE_PASSWORD,
      database: process.env.DATABASE_NAME,
      connectionLimit: 5,
    },
    {
      useTextProtocol: true,
    }
  );
  return new PrismaClient({
    adapter,
    transactionOptions: {
      maxWait: 15000,
      timeout: 20000,
    },
  });
};

const prismaStorage = new AsyncLocalStorage<PrismaClient>();

let fallbackPrisma: PrismaClient | undefined;
const getActivePrisma = (): PrismaClient => {
  const storeClient = prismaStorage.getStore();
  if (storeClient) return storeClient;

  // Fallback for non-HTTP contexts (e.g., CLI or seed scripts)
  if (!fallbackPrisma) {
    fallbackPrisma = createPrismaClient();
  }
  return fallbackPrisma;
};

/**
 * Isolates PrismaClient + MariaDB pool per HTTP request so TCP sockets and
 * promises never cross Cloudflare Worker request boundaries.
 */
export const prismaRequestMiddleware = (
  _req: Request,
  res: Response,
  next: NextFunction
) => {
  const client = createPrismaClient();
  let disconnected = false;

  const cleanup = () => {
    if (disconnected) return;
    disconnected = true;
    void client.$disconnect().catch(() => {});
  };

  res.once("finish", cleanup);
  res.once("close", cleanup);

  prismaStorage.run(client, () => {
    next();
  });
};

const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getActivePrisma();
    const value = Reflect.get(client, prop, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});

export default prisma;
