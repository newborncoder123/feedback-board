export interface Config {
  databaseUrl: string;
  host: string;
  port: number;
  cookieSecure: boolean;
}

// Matches docker-compose.yml, so local development needs no .env file.
export const DEFAULT_DATABASE_URL = 'postgres://feedback:feedback@127.0.0.1:5434/feedback';

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const port = Number(env.PORT ?? 4001);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT must be a whole number from 1 to 65535, got "${env.PORT}"`);
  }
  return {
    databaseUrl: env.DATABASE_URL ?? DEFAULT_DATABASE_URL,
    host: env.HOST ?? '127.0.0.1',
    port,
    cookieSecure: env.NODE_ENV === 'production',
  };
}
