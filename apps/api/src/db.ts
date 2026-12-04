import pg from 'pg';

export type Db = pg.Pool;

export function createPool(databaseUrl: string): Db {
  return new pg.Pool({ connectionString: databaseUrl, max: 10 });
}

/** Postgres error code carried by errors from the pg driver, if any. */
export function pgErrorCode(err: unknown): string | undefined {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = (err as { code: unknown }).code;
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
}

export const UNIQUE_VIOLATION = '23505';
export const FOREIGN_KEY_VIOLATION = '23503';
export const DUPLICATE_DATABASE = '42P04';

export function databaseName(databaseUrl: string): string {
  return decodeURIComponent(new URL(databaseUrl).pathname.slice(1));
}

/** Creates the database named in the URL if it does not exist yet. */
export async function ensureDatabase(databaseUrl: string): Promise<void> {
  const name = databaseName(databaseUrl);
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) {
    throw new Error(`Refusing to create a database with the unusual name "${name}"`);
  }
  const adminUrl = new URL(databaseUrl);
  adminUrl.pathname = '/postgres';
  const client = new pg.Client({ connectionString: adminUrl.toString() });
  await client.connect();
  try {
    const existing = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (existing.rowCount === 0) {
      try {
        await client.query(`CREATE DATABASE ${name}`);
      } catch (err) {
        // Another process created it between our check and our create.
        if (pgErrorCode(err) !== DUPLICATE_DATABASE) throw err;
      }
    }
  } finally {
    await client.end();
  }
}

/**
 * Deletes every row. Only allowed on throwaway databases, so a wrong
 * DATABASE_URL can never wipe development or production data.
 */
export async function truncateAll(db: Db, databaseUrl: string): Promise<void> {
  const name = databaseName(databaseUrl);
  if (!name.endsWith('_test') && !name.endsWith('_e2e')) {
    throw new Error(`Refusing to truncate "${name}": its name must end in _test or _e2e`);
  }
  await db.query('TRUNCATE users, sessions, posts, votes, comments RESTART IDENTITY CASCADE');
}
