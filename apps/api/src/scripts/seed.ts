import { loadConfig } from '../config.js';
import { createPool } from '../db.js';
import { seed } from '../seed.js';

const db = createPool(loadConfig().databaseUrl);
try {
  const inserted = await seed(db);
  console.log(inserted ? 'Sample data added.' : 'Skipped: the database already has users.');
} finally {
  await db.end();
}
