import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { createPool, truncateAll, type Db } from '../src/db.js';
import type { Post, User } from '../src/types.js';

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgres://feedback:feedback@127.0.0.1:5434/feedback_test';

export interface TestContext {
  app: FastifyInstance;
  db: Db;
  reset(): Promise<void>;
  close(): Promise<void>;
}

export async function createTestContext(): Promise<TestContext> {
  const db = createPool(TEST_DATABASE_URL);
  const app = await buildApp({ db, cookieSecure: false });
  return {
    app,
    db,
    reset: () => truncateAll(db, TEST_DATABASE_URL),
    close: async () => {
      await app.close();
      await db.end();
    },
  };
}

export interface SignedInUser {
  user: User;
  /** Session cookie value; pass as `cookies: { sid }`. */
  sid: string;
}

let counter = 0;

export async function signup(
  ctx: TestContext,
  overrides: Partial<{ email: string; name: string; password: string }> = {},
): Promise<SignedInUser> {
  counter += 1;
  const res = await ctx.app.inject({
    method: 'POST',
    url: '/api/auth/signup',
    payload: {
      email: `user${counter}@example.com`,
      name: `User ${counter}`,
      password: 'password-123',
      ...overrides,
    },
  });
  if (res.statusCode !== 201) throw new Error(`signup failed: ${res.statusCode} ${res.body}`);
  const sid = res.cookies.find((cookie) => cookie.name === 'sid')?.value;
  if (!sid) throw new Error('signup did not set a session cookie');
  return { user: res.json<{ user: User }>().user, sid };
}

export async function signupAdmin(ctx: TestContext): Promise<SignedInUser> {
  const account = await signup(ctx);
  await ctx.db.query(`UPDATE users SET role = 'admin' WHERE id = $1`, [account.user.id]);
  return { ...account, user: { ...account.user, role: 'admin' } };
}

export async function createPost(
  ctx: TestContext,
  sid: string,
  title = 'A post',
  body = '',
): Promise<Post> {
  const res = await ctx.app.inject({
    method: 'POST',
    url: '/api/posts',
    cookies: { sid },
    payload: { title, body },
  });
  if (res.statusCode !== 201) throw new Error(`createPost failed: ${res.statusCode} ${res.body}`);
  return res.json<{ post: Post }>().post;
}
