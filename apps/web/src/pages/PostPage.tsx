import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  api,
  ApiError,
  errorMessage,
  POST_STATUSES,
  STATUS_LABELS,
  type Comment,
  type Post,
  type PostStatus,
} from '../api.js';
import { useAuth } from '../auth.js';
import { StatusBadge } from '../components/StatusBadge.js';
import { VoteButton } from '../components/VoteButton.js';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function PostPage() {
  const params = useParams();
  const id = Number(params.id);
  const { user } = useAuth();
  const navigate = useNavigate();

  const [post, setPost] = useState<Post | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const userId = user?.id;
  useEffect(() => {
    if (!Number.isInteger(id) || id < 1) {
      setMissing(true);
      return;
    }
    let cancelled = false;
    setMissing(false);
    setError(null);
    Promise.all([api.getPost(id), api.listComments(id)])
      .then(([postRes, commentsRes]) => {
        if (cancelled) return;
        setPost(postRes.post);
        setComments(commentsRes.comments);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && (err.status === 404 || err.status === 400)) setMissing(true);
        else setError(errorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, [id, userId]);

  async function run(action: () => Promise<{ post: Post }>) {
    setBusy(true);
    setError(null);
    try {
      setPost((await action()).post);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (missing) {
    return (
      <>
        <p>This post does not exist.</p>
        <Link to="/">Back to all feedback</Link>
      </>
    );
  }
  if (!post) {
    return error ? (
      <p role="alert" className="error">
        {error}
      </p>
    ) : (
      <p className="muted">Loading…</p>
    );
  }

  return (
    <>
      <p>
        <Link to="/">← All feedback</Link>
      </p>
      <article className="card post-row">
        <VoteButton
          post={post}
          disabled={busy}
          onToggle={() => {
            if (!user) void navigate('/login');
            else void run(() => api.setVote(post.id, !post.viewerHasVoted));
          }}
        />
        <div className="post-main">
          <h1>{post.title}</h1>
          {post.body ? <p className="post-body">{post.body}</p> : null}
          <p className="meta">
            <StatusBadge status={post.status} />
            <span>{post.authorName}</span>
            <time dateTime={post.createdAt}>{dateFormat.format(new Date(post.createdAt))}</time>
          </p>
          {user?.role === 'admin' ? (
            <label className="status-control">
              Status{' '}
              <select
                value={post.status}
                disabled={busy}
                onChange={(event) => void run(() => api.setStatus(post.id, event.target.value as PostStatus))}
              >
                {POST_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {STATUS_LABELS[value]}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
      </article>

      {error ? (
        <p role="alert" className="error">
          {error}
        </p>
      ) : null}

      <section aria-labelledby="comments-heading">
        <h2 id="comments-heading">Comments ({comments.length})</h2>
        {comments.length === 0 ? <p className="muted">No comments yet.</p> : null}
        <ul className="comment-list" aria-label="Comments">
          {comments.map((comment) => (
            <li key={comment.id} className="card">
              <p className="comment-body">{comment.body}</p>
              <p className="meta">
                <span>{comment.authorName}</span>
                <time dateTime={comment.createdAt}>{dateFormat.format(new Date(comment.createdAt))}</time>
              </p>
            </li>
          ))}
        </ul>
        {user ? (
          <CommentForm postId={post.id} onAdded={(comment) => setComments((current) => [...current, comment])} />
        ) : (
          <p className="muted">
            <Link to="/login">Log in</Link> to comment.
          </p>
        )}
      </section>
    </>
  );
}

function CommentForm({ postId, onAdded }: { postId: number; onAdded(comment: Comment): void }) {
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const { comment } = await api.addComment(postId, body);
      setBody('');
      onAdded(comment);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="card form" onSubmit={(event) => void submit(event)}>
      <label>
        Add a comment
        <textarea value={body} onChange={(event) => setBody(event.target.value)} maxLength={2000} rows={3} required />
      </label>
      {error ? (
        <p role="alert" className="error">
          {error}
        </p>
      ) : null}
      <button type="submit" className="button" disabled={saving}>
        {saving ? 'Sending…' : 'Comment'}
      </button>
    </form>
  );
}
