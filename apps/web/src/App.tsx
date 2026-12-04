import { Link, Route, Routes } from 'react-router';
import { useAuth } from './auth.js';
import { BoardPage } from './pages/BoardPage.js';
import { LoginPage } from './pages/LoginPage.js';
import { PostPage } from './pages/PostPage.js';
import { SignupPage } from './pages/SignupPage.js';

export function App() {
  const { user, loading, logout } = useAuth();

  return (
    <>
      <header className="site-header">
        <div className="container header-row">
          <Link to="/" className="brand">
            Feedback Board
          </Link>
          <nav aria-label="Account">
            {loading ? null : user ? (
              <>
                <span className="muted">
                  {user.name}
                  {user.role === 'admin' ? ' (admin)' : ''}
                </span>
                <button type="button" className="link-button" onClick={() => void logout()}>
                  Log out
                </button>
              </>
            ) : (
              <>
                <Link to="/login">Log in</Link>
                <Link to="/signup" className="button button-small">
                  Sign up
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>
      <main className="container">
        <Routes>
          <Route path="/" element={<BoardPage />} />
          <Route path="/posts/:id" element={<PostPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="*" element={<p>Page not found.</p>} />
        </Routes>
      </main>
    </>
  );
}
