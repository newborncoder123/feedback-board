import { loadConfig } from '../config.js';
import { createPool } from '../db.js';
import { migrate } from '../migrate.js';

const db = createPool(loadConfig().databaseUrl);
try {
  const ran = await migrate(db);
  console.log(ran.length === 0 ? 'Database is up to date.' : `Applied: ${ran.join(', ')}`);
} finally {
  await db.end();
}
