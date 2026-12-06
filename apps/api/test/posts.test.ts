import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Post } from '../src/types.js';
import { createPost, createTestContext, signup, signupAdmin, type TestContext } from './helpers.js';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestContext();
});
beforeEach(() => ctx.reset());
afterAll(() => ctx.close());

async function listPosts(query = '', sid?: string): Promise<Post[]> {
  const res = await ctx.app.inject({
    method: 'GET',
    url: `/api/posts${query}`,
    ...(sid ? { cookies: { sid } } : {}),
  });
  expect(res.statusCode).toBe(200);
  return res.json<{ posts: Post[] }>().posts;
}

async function vote(postId: number, sid: string): Promise<void> {
  const res = await ctx.app.inject({ method: 'PUT', url: `/api/posts/${postId}/vote`, cookies: { sid } });
  expect(res.statusCode).toBe(200);
}

describe('creating a post', () => {
  it('requires sign-in', async () => {
    const res = await ctx.app.inject({ method: 'POST', url: '/api/posts', payload: { title: 'Hi' } });
    expect(res.statusCode).toBe(401);
  });

  it('creates an open post with no votes', async () => {
    const { user, sid } = await signup(ctx);
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/posts',
      cookies: { sid },
      payload: { title: 'Dark mode', body: 'Please' },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().post).toEqual({
      id: expect.any(Number),
      title: 'Dark mode',
      body: 'Please',
      status: 'open',
      createdAt: expect.any(String),
      authorName: user.name,
      voteCount: 0,
      commentCount: 0,
      viewerHasVoted: false,
    });
  });

  it.each([
    ['an empty title', { title: '' }],
    ['a title over 120 characters', { title: 'x'.repeat(121) }],
    ['a body over 5000 characters', { title: 'ok', body: 'x'.repeat(5001) }],
    ['a title of only spaces', { title: '   ' }],
    ['a missing title', { body: 'only a body' }],
  ])('rejects %s', async (_label, payload) => {
    const { sid } = await signup(ctx);
    const res = await ctx.app.inject({ method: 'POST', url: '/api/posts', cookies: { sid }, payload });
    expect(res.statusCode).toBe(400);
  });

  it('explains why a title of only spaces is rejected', async () => {
    const { sid } = await signup(ctx);
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/posts',
      cookies: { sid },
      payload: { title: '   ' },
    });
    expect(res.statusCode).toBe(400);
    expect(JSON.stringify(res.json())).toContain('The title cannot be blank');
  });

  it('removes spaces around the title before saving', async () => {
    const { sid } = await signup(ctx);
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/posts',
      cookies: { sid },
      payload: { title: '  Hello  ' },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().post.title).toBe('Hello');
  });
});

describe('reading posts', () => {
  it('returns one post by id', async () => {
    const { sid } = await signup(ctx);
    const created = await createPost(ctx, sid, 'Find me');
    const res = await ctx.app.inject({ method: 'GET', url: `/api/posts/${created.id}` });
    expect(res.statusCode).toBe(200);
    expect(res.json().post.title).toBe('Find me');
  });

  it('answers 404 for a post that does not exist', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/api/posts/999' });
    expect(res.statusCode).toBe(404);
  });

  it.each(['abc', '0', '-1', '1.5', '99999999999'])('answers 400 for the id "%s"', async (id) => {
    const res = await ctx.app.inject({ method: 'GET', url: `/api/posts/${id}` });
    expect(res.statusCode).toBe(400);
  });

  it('sorts by most votes first by default', async () => {
    const a = await signup(ctx);
    const b = await signup(ctx);
    const none = await createPost(ctx, a.sid, 'No votes');
    const two = await createPost(ctx, a.sid, 'Two votes');
    const one = await createPost(ctx, a.sid, 'One vote');
    await vote(two.id, a.sid);
    await vote(two.id, b.sid);
    await vote(one.id, a.sid);

    const posts = await listPosts();
    expect(posts.map((p) => p.id)).toEqual([two.id, one.id, none.id]);
    expect(posts.map((p) => p.voteCount)).toEqual([2, 1, 0]);
  });

  it('counts votes and comments correctly on a post that has both', async () => {
    const a = await signup(ctx);
    const b = await signup(ctx);
    const post = await createPost(ctx, a.sid);
    await vote(post.id, a.sid);
    await vote(post.id, b.sid);
    for (const body of ['One', 'Two', 'Three']) {
      await ctx.app.inject({
        method: 'POST',
        url: `/api/posts/${post.id}/comments`,
        cookies: { sid: a.sid },
        payload: { body },
      });
    }

    const [listed] = await listPosts();
    expect(listed?.voteCount).toBe(2);
    expect(listed?.commentCount).toBe(3);
    const single = await ctx.app.inject({ method: 'GET', url: `/api/posts/${post.id}` });
    expect(single.json<{ post: Post }>().post.voteCount).toBe(2);
  });

  it('sorts newest first when sort=new', async () => {
    const a = await signup(ctx);
    const first = await createPost(ctx, a.sid, 'First');
    const second = await createPost(ctx, a.sid, 'Second');
    const third = await createPost(ctx, a.sid, 'Third');
    await vote(first.id, a.sid);

    const posts = await listPosts('?sort=new');
    expect(posts.map((p) => p.id)).toEqual([third.id, second.id, first.id]);
  });

  it('filters by status', async () => {
    const admin = await signupAdmin(ctx);
    const open = await createPost(ctx, admin.sid, 'Open one');
    const planned = await createPost(ctx, admin.sid, 'Planned one');
    await ctx.app.inject({
      method: 'PATCH',
      url: `/api/posts/${planned.id}/status`,
      cookies: { sid: admin.sid },
      payload: { status: 'planned' },
    });

    expect((await listPosts('?status=planned')).map((p) => p.id)).toEqual([planned.id]);
    expect((await listPosts('?status=open')).map((p) => p.id)).toEqual([open.id]);
    expect(await listPosts('?status=done')).toEqual([]);
  });

  it('rejects an unknown sort or status', async () => {
    const badSort = await ctx.app.inject({ method: 'GET', url: '/api/posts?sort=random' });
    const badStatus = await ctx.app.inject({ method: 'GET', url: '/api/posts?status=archived' });
    expect(badSort.statusCode).toBe(400);
    expect(badStatus.statusCode).toBe(400);
  });

  it('marks which posts the viewer voted for', async () => {
    const a = await signup(ctx);
    const b = await signup(ctx);
    const post = await createPost(ctx, a.sid);
    await vote(post.id, a.sid);

    expect((await listPosts('', a.sid))[0]?.viewerHasVoted).toBe(true);
    expect((await listPosts('', b.sid))[0]?.viewerHasVoted).toBe(false);
    expect((await listPosts())[0]?.viewerHasVoted).toBe(false);
  });
});

describe('voting', () => {
  it('requires sign-in', async () => {
    const { sid } = await signup(ctx);
    const post = await createPost(ctx, sid);
    const res = await ctx.app.inject({ method: 'PUT', url: `/api/posts/${post.id}/vote` });
    expect(res.statusCode).toBe(401);
  });

  it('counts one vote per user however often they vote', async () => {
    const a = await signup(ctx);
    const b = await signup(ctx);
    const post = await createPost(ctx, a.sid);

    await vote(post.id, a.sid);
    await vote(post.id, a.sid);
    const res = await ctx.app.inject({
      method: 'PUT',
      url: `/api/posts/${post.id}/vote`,
      cookies: { sid: b.sid },
    });
    expect(res.json().post).toMatchObject({ voteCount: 2, viewerHasVoted: true });
  });

  it('keeps one vote when the same user votes many times at once', async () => {
    const { sid } = await signup(ctx);
    const post = await createPost(ctx, sid);
    const responses = await Promise.all(
      Array.from({ length: 8 }, () =>
        ctx.app.inject({ method: 'PUT', url: `/api/posts/${post.id}/vote`, cookies: { sid } }),
      ),
    );
    expect(responses.every((res) => res.statusCode === 200)).toBe(true);
    const count = await ctx.db.query<{ n: number }>('SELECT COUNT(*)::int AS n FROM votes');
    expect(count.rows[0]?.n).toBe(1);
  });

  it('removes a vote, and removing twice is harmless', async () => {
    const { sid } = await signup(ctx);
    const post = await createPost(ctx, sid);
    await vote(post.id, sid);

    const first = await ctx.app.inject({ method: 'DELETE', url: `/api/posts/${post.id}/vote`, cookies: { sid } });
    const second = await ctx.app.inject({ method: 'DELETE', url: `/api/posts/${post.id}/vote`, cookies: { sid } });
    expect(first.json().post).toMatchObject({ voteCount: 0, viewerHasVoted: false });
    expect(second.statusCode).toBe(200);
    expect(second.json().post.voteCount).toBe(0);
  });

  it('answers 404 when the post does not exist', async () => {
    const { sid } = await signup(ctx);
    const put = await ctx.app.inject({ method: 'PUT', url: '/api/posts/999/vote', cookies: { sid } });
    const del = await ctx.app.inject({ method: 'DELETE', url: '/api/posts/999/vote', cookies: { sid } });
    expect(put.statusCode).toBe(404);
    expect(del.statusCode).toBe(404);
  });
});

describe('changing status', () => {
  it('is refused for visitors and for ordinary users', async () => {
    const user = await signup(ctx);
    const post = await createPost(ctx, user.sid);
    const request = { method: 'PATCH', url: `/api/posts/${post.id}/status`, payload: { status: 'done' } } as const;

    const anonymous = await ctx.app.inject(request);
    const ordinary = await ctx.app.inject({ ...request, cookies: { sid: user.sid } });
    expect(anonymous.statusCode).toBe(401);
    expect(ordinary.statusCode).toBe(403);

    const after = await ctx.app.inject({ method: 'GET', url: `/api/posts/${post.id}` });
    expect(after.json().post.status).toBe('open');
  });

  it('lets an admin change it', async () => {
    const admin = await signupAdmin(ctx);
    const post = await createPost(ctx, admin.sid);
    const res = await ctx.app.inject({
      method: 'PATCH',
      url: `/api/posts/${post.id}/status`,
      cookies: { sid: admin.sid },
      payload: { status: 'planned' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().post.status).toBe('planned');
  });

  it('rejects an unknown status and a missing post', async () => {
    const admin = await signupAdmin(ctx);
    const post = await createPost(ctx, admin.sid);
    const badStatus = await ctx.app.inject({
      method: 'PATCH',
      url: `/api/posts/${post.id}/status`,
      cookies: { sid: admin.sid },
      payload: { status: 'archived' },
    });
    const missing = await ctx.app.inject({
      method: 'PATCH',
      url: '/api/posts/999/status',
      cookies: { sid: admin.sid },
      payload: { status: 'done' },
    });
    expect(badStatus.statusCode).toBe(400);
    expect(missing.statusCode).toBe(404);
  });
});
