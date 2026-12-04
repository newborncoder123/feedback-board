import { hashPassword } from './auth.js';
import type { Db } from './db.js';
import type { PostStatus, Role } from './types.js';

// Sample accounts for local development and browser tests only.
export const SEED_USERS = [
  { email: 'admin@example.com', name: 'Asha Admin', password: 'admin-password', role: 'admin' },
  { email: 'alice@example.com', name: 'Alice', password: 'alice-password', role: 'user' },
  { email: 'bob@example.com', name: 'Bob', password: 'bob-password', role: 'user' },
] as const satisfies readonly { email: string; name: string; password: string; role: Role }[];

type SeedEmail = (typeof SEED_USERS)[number]['email'];

interface SeedPost {
  author: SeedEmail;
  title: string;
  body: string;
  status: PostStatus;
  hoursAgo: number;
  voters: SeedEmail[];
  comments: { author: SeedEmail; body: string }[];
}

const SEED_POSTS: SeedPost[] = [
  {
    author: 'alice@example.com',
    title: 'Dark mode',
    body: 'The board is very bright at night. A dark theme would help.',
    status: 'planned',
    hoursAgo: 72,
    voters: ['alice@example.com', 'bob@example.com'],
    comments: [
      { author: 'bob@example.com', body: 'Yes please. Following the system setting would be enough.' },
      { author: 'admin@example.com', body: 'Planned for the next release.' },
    ],
  },
  {
    author: 'bob@example.com',
    title: 'Export feedback to CSV',
    body: 'I want to share the list of requests with people who do not use the board.',
    status: 'open',
    hoursAgo: 48,
    voters: ['bob@example.com'],
    comments: [],
  },
  {
    author: 'alice@example.com',
    title: 'Search posts',
    body: 'It is hard to find out whether an idea was already posted.',
    status: 'open',
    hoursAgo: 30,
    voters: ['alice@example.com', 'bob@example.com', 'admin@example.com'],
    comments: [{ author: 'bob@example.com', body: 'This would also cut down on duplicates.' }],
  },
  {
    author: 'bob@example.com',
    title: 'Keyboard shortcuts',
    body: 'Let me move through posts and vote without the mouse.',
    status: 'open',
    hoursAgo: 20,
    voters: [],
    comments: [],
  },
  {
    author: 'admin@example.com',
    title: 'Sign in with email and password',
    body: 'Accounts so that each person can vote once.',
    status: 'done',
    hoursAgo: 200,
    voters: ['alice@example.com'],
    comments: [],
  },
  {
    author: 'alice@example.com',
    title: 'Email me when my post changes status',
    body: 'I would like to know when something I asked for is planned or done.',
    status: 'open',
    hoursAgo: 5,
    voters: ['bob@example.com'],
    comments: [],
  },
];

/**
 * Fills an empty database with sample data. Does nothing if any user exists,
 * so running it twice is safe. Returns whether it inserted anything.
 */
export async function seed(db: Db): Promise<boolean> {
  const hashes = new Map<SeedEmail, string>();
  for (const user of SEED_USERS) hashes.set(user.email, await hashPassword(user.password));

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    // Serialises two seed runs that start together.
    await client.query('LOCK TABLE users IN EXCLUSIVE MODE');
    const existing = await client.query('SELECT 1 FROM users LIMIT 1');
    if (existing.rowCount !== 0) {
      await client.query('ROLLBACK');
      return false;
    }

    const userIds = new Map<SeedEmail, number>();
    for (const user of SEED_USERS) {
      const inserted = await client.query<{ id: number }>(
        `INSERT INTO users (email, name, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id`,
        [user.email, user.name, hashes.get(user.email), user.role],
      );
      userIds.set(user.email, inserted.rows[0]!.id);
    }

    for (const post of SEED_POSTS) {
      const inserted = await client.query<{ id: number }>(
        `INSERT INTO posts (author_id, title, body, status, created_at, updated_at)
         VALUES ($1, $2, $3, $4, now() - make_interval(hours => $5), now() - make_interval(hours => $5))
         RETURNING id`,
        [userIds.get(post.author), post.title, post.body, post.status, post.hoursAgo],
      );
      const postId = inserted.rows[0]!.id;
      for (const voter of post.voters) {
        await client.query(`INSERT INTO votes (post_id, user_id) VALUES ($1, $2)`, [
          postId,
          userIds.get(voter),
        ]);
      }
      for (const [index, comment] of post.comments.entries()) {
        await client.query(
          `INSERT INTO comments (post_id, author_id, body, created_at)
           VALUES ($1, $2, $3, now() - make_interval(hours => $4) + make_interval(mins => $5))`,
          [postId, userIds.get(comment.author), comment.body, post.hoursAgo, (index + 1) * 10],
        );
      }
    }

    await client.query('COMMIT');
    return true;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
