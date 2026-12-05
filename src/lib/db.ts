import { Pool } from "pg";

const g = globalThis as unknown as { __pool?: Pool };

/** One pool per server instance (Fluid Compute reuses instances across requests). */
export function db(): Pool {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  g.__pool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
  return g.__pool;
}
