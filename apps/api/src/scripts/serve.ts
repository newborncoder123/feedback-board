import { loadConfig } from '../config.js';
import { createPool } from '../db.js';
import { serve } from '../server.js';

const config = loadConfig();
await serve({
  db: createPool(config.databaseUrl),
  host: config.host,
  port: config.port,
  cookieSecure: config.cookieSecure,
});
