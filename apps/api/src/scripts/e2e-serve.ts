// Starts the API for the browser tests: its own database, wiped and seeded
// on every start, on its own port.
import { createPool, ensureDatabase, truncateAll } from '../db.js';
import { migrate } from '../migrate.js';
import { seed } from '../seed.js';
import { serve } from '../server.js';

const databaseUrl =
  process.env.E2E_DATABASE_URL ?? 'postgres://feedback:feedback@127.0.0.1:5434/feedback_e2e';

await ensureDatabase(databaseUrl);
const db = createPool(databaseUrl);
await migrate(db);
await truncateAll(db, databaseUrl);
await seed(db);
await serve({ db, host: '127.0.0.1', port: 4101, cookieSecure: false });
