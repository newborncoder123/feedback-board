import cookie from '@fastify/cookie';
import Fastify, { type FastifyInstance } from 'fastify';
import type { Db } from './db.js';
import { HttpError } from './errors.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerCommentRoutes } from './routes/comments.js';
import { registerPostRoutes } from './routes/posts.js';

export interface AppDeps {
  db: Db;
  cookieSecure: boolean;
  logger?: boolean;
}

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({ logger: deps.logger ?? false });
  await app.register(cookie);

  app.setErrorHandler((err: unknown, request, reply) => {
    if (err instanceof HttpError) {
      return reply.status(err.status).send({
        error: { code: err.code, message: err.message, details: err.details },
      });
    }
    // Errors raised by the framework itself, such as a malformed JSON body.
    const status = (err as { statusCode?: unknown } | null)?.statusCode;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      const message = err instanceof Error ? err.message : 'Bad request';
      return reply.status(status).send({ error: { code: 'bad_request', message } });
    }
    request.log.error(err);
    return reply.status(500).send({
      error: { code: 'internal', message: 'Something went wrong on the server' },
    });
  });

  app.get('/api/health', async () => {
    await deps.db.query('SELECT 1');
    return { ok: true };
  });

  registerAuthRoutes(app, deps);
  registerPostRoutes(app, deps);
  registerCommentRoutes(app, deps);

  return app;
}
