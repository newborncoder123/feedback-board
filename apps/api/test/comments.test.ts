import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Comment, Post } from '../src/types.js';
import { createPost, createTestContext, signup, type TestContext } from './helpers.js';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestContext();
});
beforeEach(() => ctx.reset());
afterAll(() => ctx.close());

function addComment(postId: number, sid: string | undefined, body: unknown) {
  return ctx.app.inject({
    method: 'POST',
    url: `/api/posts/${postId}/comments`,
    ...(sid ? { cookies: { sid } } : {}),
    payload: { body },
  });
}

describe('comments', () => {
  it('requires sign-in to add one', async () => {
    const { sid } = await signup(ctx);
    const post = await createPost(ctx, sid);
    expect((await addComment(post.id, undefined, 'Hello')).statusCode).toBe(401);
  });

  it('adds a comment and lists comments oldest first', async () => {
    const a = await signup(ctx, { name: 'Ann' });
    const b = await signup(ctx, { name: 'Ben' });
    const post = await createPost(ctx, a.sid);

    const first = await addComment(post.id, a.sid, '  First  ');
    expect(first.statusCode).toBe(201);
    expect(first.json().comment).toEqual({
      id: expect.any(Number),
      body: 'First',
      createdAt: expect.any(String),
      authorName: 'Ann',
    });
    await addComment(post.id, b.sid, 'Second');

    const list = await ctx.app.inject({ method: 'GET', url: `/api/posts/${post.id}/comments` });
    expect(list.statusCode).toBe(200);
    const comments = list.json<{ comments: Comment[] }>().comments;
    expect(comments.map((c) => [c.authorName, c.body])).toEqual([
      ['Ann', 'First'],
      ['Ben', 'Second'],
    ]);
  });

  it.each([
    ['an empty comment', ''],
    ['a comment of only spaces', '   '],
    ['a comment over 2000 characters', 'x'.repeat(2001)],
    ['a comment that is not text', 42],
  ])('rejects %s', async (_label, body) => {
    const { sid } = await signup(ctx);
    const post = await createPost(ctx, sid);
    expect((await addComment(post.id, sid, body)).statusCode).toBe(400);
  });

  it('answers 404 when the post does not exist', async () => {
    const { sid } = await signup(ctx);
    const add = await addComment(999, sid, 'Hello');
    const list = await ctx.app.inject({ method: 'GET', url: '/api/posts/999/comments' });
    expect(add.statusCode).toBe(404);
    expect(list.statusCode).toBe(404);
  });

  it('shows the number of comments on the post and on the board', async () => {
    const { sid } = await signup(ctx);
    const post = await createPost(ctx, sid);
    await addComment(post.id, sid, 'One');
    await addComment(post.id, sid, 'Two');

    const single = await ctx.app.inject({ method: 'GET', url: `/api/posts/${post.id}` });
    const board = await ctx.app.inject({ method: 'GET', url: '/api/posts' });
    expect(single.json<{ post: Post }>().post.commentCount).toBe(2);
    expect(board.json<{ posts: Post[] }>().posts[0]?.commentCount).toBe(2);
  });
});
