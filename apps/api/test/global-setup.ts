import { createPool, ensureDatabase } from '../src/db.js';
import { migrate } from '../src/migrate.js';
import { TEST_DATABASE_URL } from './helpers.js';

// Runs once before all test files: make sure the test database exists and is migrated.
export default async function setup(): Promise<void> {
  await ensureDatabase(TEST_DATABASE_URL);
  const db = createPool(TEST_DATABASE_URL);
  try {
    await migrate(db);
  } finally {
    await db.end();
  }
}
