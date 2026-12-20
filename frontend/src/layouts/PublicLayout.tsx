import React from 'react';
import { Link } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { Logo } from '../components/ui/Logo';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const { theme, toggleTheme } = useTheme();
  const { user } = useAuth();

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      <header className="sticky top-0 z-30 border-b border-header-line/55 bg-header text-header-text">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-8">
          <Logo to="/" variant="header" />
          <nav className="flex items-center gap-3 sm:gap-5">
            <Link to="/" className="text-sm font-medium text-header-muted hover:text-header-text">
              Discover
            </Link>
            <Link to="/search" className="text-sm font-medium text-header-muted hover:text-header-text">
              Search
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              className="flex size-9 cursor-pointer items-center justify-center rounded-lg text-header-accent hover:bg-header-text/10"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
            </button>
            {user ? (
              <Link
                to="/you"
                className="rounded-lg bg-header-accent px-3.5 py-1.5 text-sm font-bold text-header hover:opacity-90"
              >
                You
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-lg border border-header-line px-3 py-1.5 text-sm font-medium text-header-text hover:bg-header-text/10"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  className="rounded-lg bg-header-accent px-3.5 py-1.5 text-sm font-bold text-header hover:opacity-90"
                >
                  Join
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-edge py-8">
        <div className="mx-auto flex max-w-[1280px] flex-col items-start justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-8">
          <div>
            <Logo to="/" />
            <p className="mt-1.5 text-xs text-muted">
              Make things. Grow together.
            </p>
          </div>
          <div className="flex flex-wrap gap-6 text-xs font-medium text-muted">
            <Link to="/" className="hover:text-ink">Discover</Link>
            <Link to="/search" className="hover:text-ink">Search</Link>
            <Link to="/challenges" className="hover:text-ink">Challenges</Link>
            <Link to="/resources" className="hover:text-ink">Resources</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
