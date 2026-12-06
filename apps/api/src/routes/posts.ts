import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AppDeps } from '../app.js';
import { getViewer, requireAdmin, requireUser } from '../auth.js';
import { FOREIGN_KEY_VIOLATION, pgErrorCode, type Db } from '../db.js';
import { notFound, parse } from '../errors.js';
import { POST_STATUSES, type Post, type PostStatus } from '../types.js';

interface PostRow {
  id: number;
  title: string;
  body: string;
  status: PostStatus;
  created_at: Date;
  author_name: string;
  vote_count: number;
  comment_count: number;
  viewer_has_voted: boolean;
}

function toPost(row: PostRow): Post {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    status: row.status,
    createdAt: row.created_at.toISOString(),
    authorName: row.author_name,
    voteCount: row.vote_count,
    commentCount: row.comment_count,
    viewerHasVoted: row.viewer_has_voted,
  };
}

// Postgres integer columns hold at most this value.
export const idParams = z.object({ id: z.coerce.number().int().positive().max(2_147_483_647) });

const listQuery = z.object({
  sort: z.enum(['top', 'new']).default('top'),
  status: z.enum(POST_STATUSES).optional(),
});

const createBody = z.object({
  title: z.string().trim().min(1, 'The title cannot be blank').max(120),
  body: z.string().max(5000).default(''),
});

const statusBody = z.object({ status: z.enum(POST_STATUSES) });

const ORDER_BY = {
  top: 'vote_count DESC, p.created_at DESC, p.id DESC',
  new: 'p.created_at DESC, p.id DESC',
} as const;

export async function getPost(db: Db, id: number, viewerId: number | null): Promise<Post | null> {
  const result = await db.query<PostRow>(
    `SELECT p.id, p.title, p.body, p.status, p.created_at, u.name AS author_name,
            (SELECT COUNT(*)::int FROM votes v WHERE v.post_id = p.id) AS vote_count,
            (SELECT COUNT(*)::int FROM comments c WHERE c.post_id = p.id) AS comment_count,
            EXISTS (
              SELECT 1 FROM votes v WHERE v.post_id = p.id AND v.user_id = $2::int
            ) AS viewer_has_voted
     FROM posts p
     JOIN users u ON u.id = p.author_id
     WHERE p.id = $1`,
    [id, viewerId],
  );
  const row = result.rows[0];
  return row ? toPost(row) : null;
}

export function registerPostRoutes(app: FastifyInstance, { db }: AppDeps): void {
  app.get('/api/posts', async (request) => {
    const { sort, status } = parse(listQuery, request.query);
    const viewer = await getViewer(db, request);
    // The counts are correlated subqueries on purpose: joining both `votes` and
    // `comments` onto each post multiplies the rows and inflates both counts
    // (2 votes and 3 comments gave 6 and 6). Subqueries count each table on its own.
    const result = await db.query<PostRow>(
      `SELECT p.id, p.title, p.body, p.status, p.created_at, u.name AS author_name,
              (SELECT COUNT(*)::int FROM votes v WHERE v.post_id = p.id) AS vote_count,
              (SELECT COUNT(*)::int FROM comments c WHERE c.post_id = p.id) AS comment_count,
              EXISTS (
                SELECT 1 FROM votes v WHERE v.post_id = p.id AND v.user_id = $1::int
              ) AS viewer_has_voted
       FROM posts p
       JOIN users u ON u.id = p.author_id
       WHERE $2::text IS NULL OR p.status = $2::text
       ORDER BY ${ORDER_BY[sort]}`,
      [viewer?.id ?? null, status ?? null],
    );
    return { posts: result.rows.map(toPost) };
  });

  app.post('/api/posts', async (request, reply) => {
    const user = await requireUser(db, request);
    const input = parse(createBody, request.body);
    const inserted = await db.query<{ id: number }>(
      `INSERT INTO posts (author_id, title, body) VALUES ($1, $2, $3) RETURNING id`,
      [user.id, input.title, input.body],
    );
    const post = await getPost(db, inserted.rows[0]!.id, user.id);
    return reply.status(201).send({ post });
  });

  app.get('/api/posts/:id', async (request) => {
    const { id } = parse(idParams, request.params);
    const viewer = await getViewer(db, request);
    const post = await getPost(db, id, viewer?.id ?? null);
    if (!post) throw notFound('Post');
    return { post };
  });

  // PUT and DELETE are both safe to repeat: voting twice still counts once.
  app.put('/api/posts/:id/vote', async (request) => {
    const user = await requireUser(db, request);
    const { id } = parse(idParams, request.params);
    try {
      await db.query(
        `INSERT INTO votes (post_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [id, user.id],
      );
    } catch (err) {
      if (pgErrorCode(err) === FOREIGN_KEY_VIOLATION) throw notFound('Post');
      throw err;
    }
    const post = await getPost(db, id, user.id);
    if (!post) throw notFound('Post');
    return { post };
  });

  app.delete('/api/posts/:id/vote', async (request) => {
    const user = await requireUser(db, request);
    const { id } = parse(idParams, request.params);
    await db.query(`DELETE FROM votes WHERE post_id = $1 AND user_id = $2`, [id, user.id]);
    const post = await getPost(db, id, user.id);
    if (!post) throw notFound('Post');
    return { post };
  });

  app.patch('/api/posts/:id/status', async (request) => {
    const admin = await requireAdmin(db, request);
    const { id } = parse(idParams, request.params);
    const { status } = parse(statusBody, request.body);
    const updated = await db.query(
      `UPDATE posts SET status = $2, updated_at = now() WHERE id = $1`,
      [id, status],
    );
    if (updated.rowCount === 0) throw notFound('Post');
    const post = await getPost(db, id, admin.id);
    if (!post) throw notFound('Post');
    return { post };
  });
}
