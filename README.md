# Feedback Board

A small web app where people post feature requests, vote on them and comment. An admin moves each request through three statuses: open, planned, done.

## What is in the repo

| Path | Contents |
| --- | --- |
| `apps/api` | HTTP API: Node, Fastify, Postgres. Tests in `apps/api/test` |
| `apps/api/migrations` | SQL migrations, applied in file-name order |
| `apps/web` | Browser app: React, Vite |
| `e2e` | Browser tests: Playwright |

## Requirements

- Node 24 or newer
- pnpm 10
- Docker with Docker Compose

## First run

```sh
pnpm install
pnpm e2e:install   # downloads the browser the tests use, once
pnpm db:up         # Postgres on 127.0.0.1:5434
pnpm migrate       # create the tables
pnpm seed          # add sample users and posts (skipped if users exist)
pnpm dev           # API on 127.0.0.1:4001, web on http://127.0.0.1:5173
```

Sample accounts, for local use only:

| Email | Password | Role |
| --- | --- | --- |
| `admin@example.com` | `admin-password` | admin |
| `alice@example.com` | `alice-password` | user |
| `bob@example.com` | `bob-password` | user |

## Checks

| Command | What it does |
| --- | --- |
| `pnpm typecheck` | Type-checks the API, the web app and the browser tests |
| `pnpm test` | API tests against the `feedback_test` database |
| `pnpm e2e` | Browser tests against the `feedback_e2e` database |
| `pnpm check` | All three, in that order |

Both test commands need `pnpm db:up` first. They create and migrate their own databases, so they never touch the development data. The browser tests start their own servers on ports 4101 and 5274 and fail if those ports are taken.

## How it works

- **Sessions.** Sign-in sets an `sid` cookie that JavaScript cannot read. The database stores only a hash of the token.
- **One vote per user.** The primary key of the `votes` table is (post, user). Voting is `PUT` and removing a vote is `DELETE`, so repeating either is harmless.
- **Admin only.** Changing a post's status checks the user's role on the server.
- **Same origin.** In development the web server forwards `/api` to the API, so the browser talks to one address.

## Conventions

- TypeScript in strict mode. Imports inside `apps/api` end in `.js`.
- Every schema change is a new numbered file in `apps/api/migrations`. Never edit a migration that has been applied.
- Request input is validated with zod in the route file. Errors are thrown as `HttpError` and reach the client as `{ "error": { "code", "message" } }`.
- A change to behaviour comes with an API test, and with a browser test when a person can see the change.

## API

| Method and path | Who | Purpose |
| --- | --- | --- |
| `POST /api/auth/signup` | anyone | Create an account and sign in |
| `POST /api/auth/login` | anyone | Sign in |
| `POST /api/auth/logout` | anyone | Sign out |
| `GET /api/auth/me` | signed in | The current user |
| `GET /api/posts?sort=top\|new&status=` | anyone | List posts |
| `POST /api/posts` | signed in | Create a post |
| `GET /api/posts/:id` | anyone | One post |
| `PUT /api/posts/:id/vote` | signed in | Vote |
| `DELETE /api/posts/:id/vote` | signed in | Remove the vote |
| `PATCH /api/posts/:id/status` | admin | Change status |
| `GET /api/posts/:id/comments` | anyone | List comments |
| `POST /api/posts/:id/comments` | signed in | Add a comment |
| `GET /api/health` | anyone | Checks the database answers |
