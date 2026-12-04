import { buildApp } from './app.js';
import type { Db } from './db.js';

export interface ServeOptions {
  db: Db;
  host: string;
  port: number;
  cookieSecure: boolean;
}

/** Starts the HTTP server and shuts it down cleanly on Ctrl-C or a stop signal. */
export async function serve(options: ServeOptions): Promise<void> {
  const app = await buildApp({ db: options.db, cookieSecure: options.cookieSecure, logger: true });

  let closing = false;
  const shutdown = async (signal: string) => {
    if (closing) return;
    closing = true;
    app.log.info(`${signal} received, shutting down`);
    try {
      await app.close();
      await options.db.end();
      process.exit(0);
    } catch (err) {
      app.log.error(err);
      process.exit(1);
    }
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({ host: options.host, port: options.port });
}
