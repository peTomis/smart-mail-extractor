import { loadConfig } from "@/config/env";
import { migrate, openDatabase, type Db } from "@/infrastructure/database/connection";
import { seedEmails } from "@/modules/email/email.repository";

/*
 * The database used by the running app: opened once per server process, seeded
 * with the sample emails the first time. Lives in workflows because it joins
 * infrastructure (the connection) with a domain module (the email seed).
 *
 * The instance is kept on globalThis so that Next.js hot reloading in
 * development does not open a new connection on every change.
 */
const globalForDb = globalThis as unknown as { appDb?: Db };

export function getAppDatabase(): Db {
  if (!globalForDb.appDb) {
    const db = openDatabase(loadConfig().databasePath);
    seedEmails(db);
    globalForDb.appDb = db;
  } else {
    // The connection survives hot reloading, so a migration added while the dev
    // server runs would otherwise only apply after a restart. Checking costs one
    // PRAGMA read when there is nothing to do.
    migrate(globalForDb.appDb);
  }
  return globalForDb.appDb;
}
