import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  BookOpen,
  ChevronDown,
  Compass,
  Inbox,
  Library,
  LogOut,
  Moon,
  Search,
  Settings,
  Shield,
  Sun,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Logo } from '../components/ui/Logo';
import { Avatar } from '../components/ui/Avatar';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';

export function AppShell({
  children,
  rightSidebar,
}: {
  children: React.ReactNode;
  rightSidebar?: React.ReactNode;
}) {
  const { theme, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const { data: notifData } = useQuery({
    queryKey: ['notifications-count'],
    queryFn: async () => (await api.get('/notifications?filter=unread')).data.data,
    enabled: Boolean(user),
    refetchInterval: 30000,
  });

  const unreadCount = notifData?.unread_count ?? 0;

  const topNavClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex h-[64px] items-center border-b-2 px-1 text-sm font-medium transition-colors ${
      isActive
        ? 'border-header-accent text-header-text'
        : 'border-transparent text-header-muted hover:text-header-text'
    }`;

  const mobileNavClass = ({ isActive }: { isActive: boolean }) =>
    `flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-bold transition-colors ${
      isActive ? 'text-header-accent' : 'text-header-muted hover:text-header-text'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      {/* Dark Editorial Header */}
      <header className="sticky top-0 z-30 border-b border-header-line/55 bg-header text-header-text">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-8">
          <div className="flex items-center gap-8">
            <Logo to="/" variant="header" />

            <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
              <NavLink to="/" end className={topNavClass}>
                Discover
              </NavLink>
              <NavLink to="/search" className={topNavClass}>
                Search
              </NavLink>
              <NavLink to="/you" className={topNavClass}>
                You
              </NavLink>
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex size-9 cursor-pointer items-center justify-center rounded-lg text-header-accent transition-colors hover:bg-header-text/10"
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            >
              {theme === 'dark' ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
            </button>

            {user ? (
              <>
                <Link
                  to="/inbox"
                  className="hidden sm:flex size-9 items-center justify-center rounded-lg text-header-muted transition-colors hover:bg-header-text/10 hover:text-header-text"
                  aria-label="Inbox"
                  title="Inbox"
                >
                  <Inbox className="size-[18px]" />
                </Link>

                <Link
                  to="/notifications"
                  className="relative flex size-9 items-center justify-center rounded-lg text-header-muted transition-colors hover:bg-header-text/10 hover:text-header-text"
                  aria-label="Notifications"
                  title="Notifications"
                >
                  <Bell className="size-[18px]" />
                  {unreadCount > 0 && (
                    <span className="absolute right-1.5 top-1.5 flex size-4 items-center justify-center rounded-full bg-header-accent text-[10px] font-bold text-header">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </Link>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setMenuOpen((o) => !o)}
                    className="flex h-9 cursor-pointer items-center gap-2 rounded-lg px-2 text-header-text transition-colors hover:bg-header-text/10"
                    aria-label="Account menu"
                  >
                    <Avatar src={user.avatar_url} name={user.full_name} size="sm" />
                    <span className="hidden text-sm font-medium sm:inline">
                      {user.full_name.split(' ')[0]}
                    </span>
                    <ChevronDown className="size-3.5 text-header-muted" />
                  </button>

                  {menuOpen && (
                    <div
                      className="absolute right-0 mt-2 w-56 rounded-xl border border-edge bg-paper p-1.5 text-ink shadow-lg"
                      onMouseLeave={() => setMenuOpen(false)}
                    >
                      <Link
                        to={`/profile/${user.username}`}
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-wash"
                      >
                        <User className="size-4 text-muted" /> Profile & Progress
                      </Link>
                      <Link
                        to="/you"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-wash"
                      >
                        <BookOpen className="size-4 text-muted" /> Personal Workspace
                      </Link>
                      <Link
                        to="/my-communities"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-wash"
                      >
                        <Users className="size-4 text-muted" /> Communities
                      </Link>
                      <Link
                        to="/challenges"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-wash"
                      >
                        <Trophy className="size-4 text-muted" /> Challenges
                      </Link>
                      <Link
                        to="/resources"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-wash"
                      >
                        <Library className="size-4 text-muted" /> Resources
                      </Link>
                      <Link
                        to="/settings"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-wash"
                      >
                        <Settings className="size-4 text-muted" /> Settings
                      </Link>
                      {(user.role === 'admin' || user.role === 'moderator') && (
                        <Link
                          to="/admin"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-wash"
                        >
                          <Shield className="size-4 text-muted" /> Admin
                        </Link>
                      )}
                      <div className="my-1 border-t border-edge" />
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          logout();
                          navigate('/');
                        }}
                        className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-muted hover:bg-wash hover:text-ink"
                      >
                        <LogOut className="size-4" /> Sign out
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className="rounded-lg border border-header-line px-3 py-1.5 text-sm font-medium text-header-text transition-colors hover:bg-header-text/10"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  className="rounded-lg bg-header-accent px-3.5 py-1.5 text-sm font-bold text-header transition-opacity hover:opacity-90"
                >
                  Join
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <div
        className={`mx-auto w-full flex-1 px-4 pt-8 pb-24 sm:px-8 md:pb-14 ${
          rightSidebar
            ? 'max-w-[1280px] grid gap-10 lg:grid-cols-[minmax(0,1fr)_300px]'
            : 'max-w-[1160px]'
        }`}
      >
        <main className="min-w-0">{children}</main>

        {rightSidebar && (
          <aside className="hidden lg:block">
            <div className="sticky top-24 space-y-6">{rightSidebar}</div>
          </aside>
        )}
      </div>

      {/* Minimal Editorial Footer (Desktop) */}
      <footer className="hidden border-t border-edge py-8 md:block">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between px-8 text-xs text-muted">
          <div className="flex items-center gap-3">
            <span className="font-editorial text-base font-medium text-ink">
              hobbyroom<span className="text-moon">.</span>
            </span>
            <span>Make things. Grow together.</span>
          </div>
          <div className="flex items-center gap-6 font-medium">
            <Link to="/" className="hover:text-ink">Discover</Link>
            <Link to="/search" className="hover:text-ink">Search</Link>
            <Link to="/challenges" className="hover:text-ink">Challenges</Link>
            <Link to="/resources" className="hover:text-ink">Resources</Link>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-header-line/60 bg-header py-1.5 md:hidden"
      >
        <NavLink to="/" end className={mobileNavClass}>
          <Compass className="size-5" /> Discover
        </NavLink>
        <NavLink to="/search" className={mobileNavClass}>
          <Search className="size-5" /> Search
        </NavLink>
        <NavLink to="/you" className={mobileNavClass}>
          <BookOpen className="size-5" /> You
        </NavLink>
        {user ? (
          <NavLink to={`/profile/${user.username}`} className={mobileNavClass}>
            <User className="size-5" /> Profile
          </NavLink>
        ) : (
          <NavLink to="/login" className={mobileNavClass}>
            <User className="size-5" /> Sign in
          </NavLink>
        )}
      </nav>
    </div>
  );
}
