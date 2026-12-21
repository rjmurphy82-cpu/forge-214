import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { pg?: ReturnType<typeof postgres> };

function makeClient() {
  // postgres.js connects lazily, so a build without DATABASE_URL still succeeds;
  // queries fail with a clear connection error until the database is added.
  const url = process.env.DATABASE_URL ?? "postgres://database-url-not-set@127.0.0.1:1/none";
  return postgres(url, { max: 5, prepare: false, connect_timeout: 10 });
}

const client = globalForDb.pg ?? makeClient();
if (process.env.NODE_ENV !== "production") globalForDb.pg = client;

export const db = drizzle(client, { schema });
export { schema };
