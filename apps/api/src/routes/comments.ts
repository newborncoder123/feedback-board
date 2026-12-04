import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AppDeps } from '../app.js';
import { requireUser } from '../auth.js';
import { FOREIGN_KEY_VIOLATION, pgErrorCode } from '../db.js';
import { notFound, parse } from '../errors.js';
import type { Comment } from '../types.js';
import { idParams } from './posts.js';

interface CommentRow {
  id: number;
  body: string;
  created_at: Date;
  author_name: string;
}

function toComment(row: CommentRow): Comment {
  return {
    id: row.id,
    body: row.body,
    createdAt: row.created_at.toISOString(),
    authorName: row.author_name,
  };
}

const createBody = z.object({ body: z.string().trim().min(1).max(2000) });

export function registerCommentRoutes(app: FastifyInstance, { db }: AppDeps): void {
  app.get('/api/posts/:id/comments', async (request) => {
    const { id } = parse(idParams, request.params);
    const post = await db.query('SELECT 1 FROM posts WHERE id = $1', [id]);
    if (post.rowCount === 0) throw notFound('Post');
    const result = await db.query<CommentRow>(
      `SELECT c.id, c.body, c.created_at, u.name AS author_name
       FROM comments c
       JOIN users u ON u.id = c.author_id
       WHERE c.post_id = $1
       ORDER BY c.created_at ASC, c.id ASC`,
      [id],
    );
    return { comments: result.rows.map(toComment) };
  });

  app.post('/api/posts/:id/comments', async (request, reply) => {
    const user = await requireUser(db, request);
    const { id } = parse(idParams, request.params);
    const input = parse(createBody, request.body);
    let row: { id: number; created_at: Date };
    try {
      const inserted = await db.query<{ id: number; created_at: Date }>(
        `INSERT INTO comments (post_id, author_id, body) VALUES ($1, $2, $3)
         RETURNING id, created_at`,
        [id, user.id, input.body],
      );
      row = inserted.rows[0]!;
    } catch (err) {
      if (pgErrorCode(err) === FOREIGN_KEY_VIOLATION) throw notFound('Post');
      throw err;
    }
    const comment = toComment({ ...row, body: input.body, author_name: user.name });
    return reply.status(201).send({ comment });
  });
}
