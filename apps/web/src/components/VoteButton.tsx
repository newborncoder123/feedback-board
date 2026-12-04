import type { Post } from '../api.js';

interface Props {
  post: Post;
  disabled?: boolean;
  onToggle(): void;
}

export function VoteButton({ post, disabled = false, onToggle }: Props) {
  return (
    <button
      type="button"
      className={post.viewerHasVoted ? 'vote vote-on' : 'vote'}
      aria-pressed={post.viewerHasVoted}
      aria-label={`Vote for ${post.title}`}
      disabled={disabled}
      onClick={onToggle}
    >
      <span aria-hidden="true">▲</span>
      <span className="vote-count">{post.voteCount}</span>
    </button>
  );
}
