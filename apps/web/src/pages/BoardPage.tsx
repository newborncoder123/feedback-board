import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { api, errorMessage, POST_STATUSES, STATUS_LABELS, type Post, type PostStatus, type Sort } from '../api.js';
import { useAuth } from '../auth.js';
import { StatusBadge } from '../components/StatusBadge.js';
import { VoteButton } from '../components/VoteButton.js';

export function BoardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [sort, setSort] = useState<Sort>('top');
  const [status, setStatus] = useState<PostStatus | 'all'>('all');
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [votingId, setVotingId] = useState<number | null>(null);

  const userId = user?.id;
  useEffect(() => {
    // If the filters change while a request is in flight, drop the old answer.
    let cancelled = false;
    setError(null);
    api
      .listPosts(sort, status === 'all' ? undefined : status)
      .then((res) => {
        if (!cancelled) setPosts(res.posts);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(errorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, [sort, status, reloadKey, userId]);

  async function toggleVote(post: Post) {
    if (!user) {
      void navigate('/login');
      return;
    }
    setVotingId(post.id);
    setError(null);
    try {
      const { post: updated } = await api.setVote(post.id, !post.viewerHasVoted);
      setPosts((current) => current?.map((p) => (p.id === updated.id ? updated : p)) ?? null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setVotingId(null);
    }
  }

  return (
    <>
      <h1>Feedback</h1>
      {user ? (
        <NewPostForm onCreated={() => setReloadKey((key) => key + 1)} />
      ) : (
        <p className="card muted">
          <Link to="/login">Log in</Link> or <Link to="/signup">sign up</Link> to post feedback and vote.
        </p>
      )}

      <div className="toolbar">
        <label>
          Sort by{' '}
          <select value={sort} onChange={(event) => setSort(event.target.value as Sort)}>
            <option value="top">Most votes</option>
            <option value="new">Newest</option>
          </select>
        </label>
        <label>
          Show{' '}
          <select value={status} onChange={(event) => setStatus(event.target.value as PostStatus | 'all')}>
            <option value="all">All</option>
            {POST_STATUSES.map((value) => (
              <option key={value} value={value}>
                {STATUS_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error ? (
        <p role="alert" className="error">
          {error}
        </p>
      ) : null}

      {posts === null ? (
        error ? null : <p className="muted">Loading…</p>
      ) : posts.length === 0 ? (
        <p className="muted">No posts here yet.</p>
      ) : (
        <ul className="post-list" aria-label="Posts">
          {posts.map((post) => (
            <li key={post.id} className="card post-row">
              <VoteButton post={post} disabled={votingId === post.id} onToggle={() => void toggleVote(post)} />
              <div className="post-main">
                <h2>
                  <Link to={`/posts/${post.id}`}>{post.title}</Link>
                </h2>
                {post.body ? <p className="post-excerpt">{post.body}</p> : null}
                <p className="meta">
                  <StatusBadge status={post.status} />
                  <span>{post.authorName}</span>
                  <span>
                    {post.commentCount} {post.commentCount === 1 ? 'comment' : 'comments'}
                  </span>
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function NewPostForm({ onCreated }: { onCreated(): void }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await api.createPost({ title, body });
      setTitle('');
      setBody('');
      onCreated();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="card form" onSubmit={(event) => void submit(event)}>
      <label>
        Title
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={120}
          required
          placeholder="What would you like to see?"
        />
      </label>
      <label>
        Details
        <textarea value={body} onChange={(event) => setBody(event.target.value)} maxLength={5000} rows={3} />
      </label>
      {error ? (
        <p role="alert" className="error">
          {error}
        </p>
      ) : null}
      <button type="submit" className="button" disabled={saving}>
        {saving ? 'Posting…' : 'Post feedback'}
      </button>
    </form>
  );
}
