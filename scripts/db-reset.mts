/**
 * Deletes the local database. The app recreates and seeds it on the next start,
 * which brings the demo back to its initial state.
 *
 * Usage: npm run db:reset (stop the dev server first)
 */
import { rmSync } from "node:fs";

const DB_PATH = "data/app.db";

for (const file of [DB_PATH, `${DB_PATH}-wal`, `${DB_PATH}-shm`]) rmSync(file, { force: true });
console.log(`Deleted ${DB_PATH}. It will be recreated with the sample emails on the next start.`);
