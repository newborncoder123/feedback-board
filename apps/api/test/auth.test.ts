import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, signup, type TestContext } from './helpers.js';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestContext();
});
beforeEach(() => ctx.reset());
afterAll(() => ctx.close());

describe('signup', () => {
  it('creates a user, signs them in and never returns the password', async () => {
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: { email: 'New.Person@Example.com', name: '  New Person ', password: 'password-123' },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toEqual({
      user: { id: expect.any(Number), email: 'new.person@example.com', name: 'New Person', role: 'user' },
    });
    const cookie = res.cookies.find((c) => c.name === 'sid');
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax', path: '/' });
    expect(cookie?.value.length).toBeGreaterThan(20);
  });

  it('stores a hash, not the password', async () => {
    await signup(ctx, { email: 'a@example.com', password: 'password-123' });
    const row = await ctx.db.query<{ password_hash: string }>('SELECT password_hash FROM users');
    expect(row.rows[0]?.password_hash).toMatch(/^scrypt\$/);
    expect(row.rows[0]?.password_hash).not.toContain('password-123');
  });

  it('rejects an email that is already used, ignoring letter case', async () => {
    await signup(ctx, { email: 'taken@example.com' });
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: { email: 'TAKEN@example.com', name: 'Other', password: 'password-123' },
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('email_taken');
  });

  it.each([
    ['a short password', { email: 'a@example.com', name: 'A', password: 'short' }],
    ['a bad email', { email: 'not-an-email', name: 'A', password: 'password-123' }],
    ['an empty name', { email: 'a@example.com', name: '   ', password: 'password-123' }],
    ['a missing field', { email: 'a@example.com', name: 'A' }],
  ])('rejects %s', async (_label, payload) => {
    const res = await ctx.app.inject({ method: 'POST', url: '/api/auth/signup', payload });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('validation_failed');
  });
});

describe('login', () => {
  it('signs in with the right password', async () => {
    await signup(ctx, { email: 'a@example.com', password: 'password-123' });
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'A@example.com', password: 'password-123' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().user.email).toBe('a@example.com');
    expect(res.cookies.some((c) => c.name === 'sid')).toBe(true);
  });

  it('gives the same error for a wrong password and an unknown email', async () => {
    await signup(ctx, { email: 'a@example.com', password: 'password-123' });
    const wrongPassword = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'a@example.com', password: 'wrong-password' },
    });
    const unknownEmail = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'nobody@example.com', password: 'password-123' },
    });
    expect(wrongPassword.statusCode).toBe(401);
    expect(unknownEmail.statusCode).toBe(401);
    expect(wrongPassword.json()).toEqual(unknownEmail.json());
    expect(wrongPassword.cookies).toEqual([]);
  });
});

describe('session', () => {
  it('returns the signed-in user', async () => {
    const { user, sid } = await signup(ctx);
    const res = await ctx.app.inject({ method: 'GET', url: '/api/auth/me', cookies: { sid } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ user });
  });

  it('rejects a request with no cookie or an unknown cookie', async () => {
    const none = await ctx.app.inject({ method: 'GET', url: '/api/auth/me' });
    const unknown = await ctx.app.inject({
      method: 'GET',
      url: '/api/auth/me',
      cookies: { sid: 'made-up-token' },
    });
    expect(none.statusCode).toBe(401);
    expect(unknown.statusCode).toBe(401);
  });

  it('rejects an expired session', async () => {
    const { sid } = await signup(ctx);
    await ctx.db.query(`UPDATE sessions SET expires_at = now() - interval '1 second'`);
    const res = await ctx.app.inject({ method: 'GET', url: '/api/auth/me', cookies: { sid } });
    expect(res.statusCode).toBe(401);
  });

  it('clears the cookie on logout', async () => {
    const { sid } = await signup(ctx);
    const res = await ctx.app.inject({ method: 'POST', url: '/api/auth/logout', cookies: { sid } });
    expect(res.statusCode).toBe(204);
    expect(res.cookies.find((c) => c.name === 'sid')?.value).toBe('');
  });
});

describe('framework errors', () => {
  it('answers 400 to a malformed JSON body', async () => {
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: { 'content-type': 'application/json' },
      payload: '{not json',
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('bad_request');
  });

  it('reports healthy when the database answers', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/api/health' });
    expect(res.json()).toEqual({ ok: true });
  });
});
