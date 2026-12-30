import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";

const defaultPath = fileURLToPath(new URL("../../vitalguard.sqlite", import.meta.url));
const migrationsFolder = fileURLToPath(new URL("../../drizzle/", import.meta.url));

export function openDb() {
  const sqlite = new Database(process.env.DATABASE_PATH || defaultPath);

  try {
    sqlite.pragma("journal_mode = WAL");
    const db = drizzle(sqlite);
    migrate(db, { migrationsFolder });
    return db;
  } catch (error) {
    sqlite.close();
    throw error;
  }
}
