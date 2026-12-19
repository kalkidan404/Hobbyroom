import React from 'react';
import { Link } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { Logo } from '../components/ui/Logo';
import { Button } from '../components/ui/Button';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const { theme, toggleTheme } = useTheme();
  const { user } = useAuth();

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      <header className="sticky top-0 z-30 border-b border-edge bg-paper">
        <div className="mx-auto flex min-h-[70px] max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 sm:px-7 lg:px-9">
          <Logo to="/" />
          <nav className="flex items-center gap-2 sm:gap-5">
            <Link to="/explore" className="text-sm font-bold text-muted hover:text-ink">
              Explore
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              className="flex size-10 cursor-pointer items-center justify-center rounded-xl text-muted hover:bg-wash hover:text-ink"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="size-5" /> : <Moon className="size-5" />}
            </button>
            {user ? (
              <Link to="/home">
                <Button variant="primary">Open workspace</Button>
              </Link>
            ) : (
              <>
                <Link to="/login" className="text-sm font-bold text-ink hover:underline">
                  Sign in
                </Link>
                <Link to="/register">
                  <Button variant="primary">Join the community</Button>
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-edge bg-paper py-10">
        <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-7 lg:px-9">
          <div>
            <Logo to="/" />
            <p className="mt-2 text-xs text-muted">
              Make things. Grow together. A hobby-based creative community.
            </p>
          </div>
          <div className="flex flex-wrap gap-5 text-sm font-medium text-muted">
            <Link to="/explore" className="hover:text-ink">
              Explore
            </Link>
            <Link to="/challenges" className="hover:text-ink">
              Challenges
            </Link>
            <Link to="/resources" className="hover:text-ink">
              Resource Library
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
