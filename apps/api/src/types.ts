export const POST_STATUSES = ['open', 'planned', 'done'] as const;
export type PostStatus = (typeof POST_STATUSES)[number];

export type Role = 'user' | 'admin';

export interface User {
  id: number;
  email: string;
  name: string;
  role: Role;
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
