// Start every e2e run from an empty database (runs before the dev server starts).
import { rmSync } from "node:fs";
for (const f of ["data/e2e.db", "data/e2e.db-wal", "data/e2e.db-shm", "data/e2e.db-journal"]) rmSync(f, { force: true });
