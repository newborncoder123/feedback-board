export const POST_STATUSES = ['open', 'planned', 'done'] as const;
export type PostStatus = (typeof POST_STATUSES)[number];
export type Sort = 'top' | 'new';

export const STATUS_LABELS: Record<PostStatus, string> = {
  open: 'Open',
  planned: 'Planned',
  done: 'Done',
};

export interface User {
  id: number;
  email: string;
  name: string;
  role: 'user' | 'admin';
}

export interface Post {
  id: number;
  title: string;
  body: string;
  status: PostStatus;
  createdAt: string;
  authorName: string;
  voteCount: number;
  commentCount: number;
  viewerHasVoted: boolean;
}

export interface Comment {
  id: number;
  body: string;
  createdAt: string;
  authorName: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  return 'Could not reach the server. Check your connection and try again.';
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method, credentials: 'same-origin' };
  if (body !== undefined) {
    init.headers = { 'content-type': 'application/json' };
    init.body = JSON.stringify(body);
  }
  const res = await fetch(`/api${path}`, init);
  if (res.status === 204) return undefined as T;

  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const error = (data as { error?: { code?: string; message?: string; details?: unknown } } | null)
      ?.error;
    const details = Array.isArray(error?.details) ? (error.details as { message?: unknown }[]) : [];
    const detail = details.find((d) => typeof d?.message === 'string')?.message as string | undefined;
    throw new ApiError(
      res.status,
      error?.code ?? 'unknown',
      detail ?? error?.message ?? `The server answered with an error (${res.status}).`,
    );
  }
  return data as T;
}

export const api = {
  me: () => request<{ user: User }>('GET', '/auth/me'),
  signup: (input: { email: string; name: string; password: string }) =>
    request<{ user: User }>('POST', '/auth/signup', input),
  login: (input: { email: string; password: string }) =>
    request<{ user: User }>('POST', '/auth/login', input),
  logout: () => request<void>('POST', '/auth/logout'),

  listPosts: (sort: Sort, status?: PostStatus) => {
    const params = new URLSearchParams({ sort });
    if (status) params.set('status', status);
    return request<{ posts: Post[] }>('GET', `/posts?${params.toString()}`);
  },
  getPost: (id: number) => request<{ post: Post }>('GET', `/posts/${id}`),
  createPost: (input: { title: string; body: string }) =>
    request<{ post: Post }>('POST', '/posts', input),
  setVote: (id: number, voted: boolean) =>
    request<{ post: Post }>(voted ? 'PUT' : 'DELETE', `/posts/${id}/vote`),
  setStatus: (id: number, status: PostStatus) =>
    request<{ post: Post }>('PATCH', `/posts/${id}/status`, { status }),

  listComments: (postId: number) =>
    request<{ comments: Comment[] }>('GET', `/posts/${postId}/comments`),
  addComment: (postId: number, body: string) =>
    request<{ comment: Comment }>('POST', `/posts/${postId}/comments`, { body }),
};
