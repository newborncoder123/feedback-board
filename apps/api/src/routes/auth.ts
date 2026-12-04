import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AppDeps } from '../app.js';
import {
  clearSessionCookie,
  createSession,
  hashPassword,
  requireUser,
  setSessionCookie,
  verifyPassword,
} from '../auth.js';
import { pgErrorCode, UNIQUE_VIOLATION } from '../db.js';
import { HttpError, parse } from '../errors.js';
import type { User } from '../types.js';

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));

const signupBody = z.object({
  email,
  name: z.string().trim().min(1).max(60),
  password: z.string().min(8).max(200),
});

const loginBody = z.object({
  email,
  password: z.string().min(1).max(200),
});

// Checked when the email is unknown, so a wrong email takes about as long
// as a wrong password and the response time does not reveal which it was.
let dummyHash: Promise<string> | undefined;

export function registerAuthRoutes(app: FastifyInstance, { db, cookieSecure }: AppDeps): void {
  app.post('/api/auth/signup', async (request, reply) => {
    const input = parse(signupBody, request.body);
    const passwordHash = await hashPassword(input.password);

    let user: User;
    try {
      const result = await db.query<User>(
        `INSERT INTO users (email, name, password_hash)
         VALUES ($1, $2, $3)
         RETURNING id, email, name, role`,
        [input.email, input.name, passwordHash],
      );
      user = result.rows[0]!;
    } catch (err) {
      if (pgErrorCode(err) === UNIQUE_VIOLATION) {
        throw new HttpError(409, 'email_taken', 'An account with this email already exists');
      }
      throw err;
    }

    setSessionCookie(reply, await createSession(db, user.id), cookieSecure);
    return reply.status(201).send({ user });
  });

  app.post('/api/auth/login', async (request, reply) => {
    const input = parse(loginBody, request.body);
    const result = await db.query<User & { password_hash: string }>(
      `SELECT id, email, name, role, password_hash FROM users WHERE lower(email) = $1`,
      [input.email],
    );
    const row = result.rows[0];

    dummyHash ??= hashPassword('not-a-real-password');
    const passwordOk = await verifyPassword(input.password, row?.password_hash ?? (await dummyHash));
    if (!row || !passwordOk) {
      throw new HttpError(401, 'invalid_credentials', 'Wrong email or password');
    }

    const user: User = { id: row.id, email: row.email, name: row.name, role: row.role };
    setSessionCookie(reply, await createSession(db, user.id), cookieSecure);
    return reply.send({ user });
  });

  app.post('/api/auth/logout', async (_request, reply) => {
    clearSessionCookie(reply);
    return reply.status(204).send();
  });

  app.get('/api/auth/me', async (request) => {
    return { user: await requireUser(db, request) };
  });
}
