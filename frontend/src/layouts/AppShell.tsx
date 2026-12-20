import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  Bookmark,
  BookOpen,
  ChevronDown,
  Compass,
  Home,
  Inbox,
  Library,
  LogOut,
  Moon,
  Plus,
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
import { CreateRecordModal } from '../components/domain/CreateRecordModal';
import type { HobbySpace } from '../types';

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
  const [searchQuery, setSearchQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const { data: notifData } = useQuery({
    queryKey: ['notifications-count'],
    queryFn: async () => (await api.get('/notifications?filter=unread')).data.data,
    enabled: Boolean(user),
    refetchInterval: 30000,
  });

  const { data: mySpaces = [] } = useQuery<HobbySpace[]>({
    queryKey: ['my-spaces'],
    queryFn: async () => (await api.get('/spaces')).data.data,
    enabled: Boolean(user),
  });

  const unreadCount = notifData?.unread_count ?? 0;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/discover?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-10 items-center gap-3 rounded-[10px] px-3 py-2 text-sm font-bold transition-colors ${
      isActive
        ? 'bg-action text-on-action'
        : 'text-muted hover:bg-wash hover:text-ink'
    }`;

  const gridCols = rightSidebar
    ? 'md:grid-cols-[54px_minmax(0,1fr)] lg:grid-cols-[204px_minmax(0,1fr)] xl:grid-cols-[204px_minmax(0,1fr)_304px]'
    : 'md:grid-cols-[54px_minmax(0,1fr)] lg:grid-cols-[204px_minmax(0,1fr)]';

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Top Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-edge bg-paper">
        <div className="mx-auto flex min-h-[70px] max-w-[1440px] flex-wrap items-center justify-between gap-x-3 px-4 sm:px-7 lg:px-9">
          <Logo to={user ? '/home' : '/'} />

          <form
            onSubmit={handleSearch}
            className="hidden sm:flex sm:max-w-[420px] sm:flex-1 items-center gap-2 rounded-[11px] border border-edge bg-wash px-3 py-1.5"
          >
            <Search className="size-4 shrink-0 text-muted" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search hobbies, people, posts…"
              className="w-full bg-transparent text-sm text-ink placeholder:text-muted focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Search"
              className="flex size-7 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-paper hover:text-ink"
            >
              <ArrowRight className="size-4" />
            </button>
          </form>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex size-11 cursor-pointer items-center justify-center rounded-xl text-muted hover:bg-wash hover:text-ink"
              aria-label="Toggle color theme"
            >
              {theme === 'dark' ? <Sun className="size-5" /> : <Moon className="size-5" />}
            </button>

            {user ? (
              <>
                <Link
                  to="/notifications"
                  className="relative flex size-11 items-center justify-center rounded-xl text-muted hover:bg-wash hover:text-ink"
                  aria-label="Notifications"
                >
                  <Bell className="size-5" />
                  {unreadCount > 0 && (
                    <span className="absolute right-2 top-2 flex size-4 items-center justify-center rounded-full bg-secondary text-[10px] font-bold text-[#FAF5F0]">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </Link>

                <button
                  type="button"
                  onClick={() => {
                    logout();
                    navigate('/');
                  }}
                  className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-[10px] border border-edge bg-wash px-3 py-1.5 text-xs font-bold text-ink transition-colors hover:bg-secondary hover:text-[#FAF5F0]"
                  aria-label="Log out"
                  title="Log out"
                >
                  <LogOut className="size-3.5" />
                  <span className="hidden sm:inline">Log out</span>
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setMenuOpen((o) => !o)}
                    className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-2 hover:bg-wash"
                  >
                    <Avatar src={user.avatar_url} name={user.full_name} size="sm" />
                    <span className="hidden text-sm font-bold text-ink sm:inline">
                      {user.full_name.split(' ')[0]}
                    </span>
                    <ChevronDown className="size-4 text-muted" />
                  </button>

                  {menuOpen && (
                    <div
                      className="absolute right-0 mt-2 w-56 rounded-[18px] border border-edge bg-paper p-2 shadow-lg"
                      onMouseLeave={() => setMenuOpen(false)}
                    >
                      <Link
                        to={`/profile/${user.username}`}
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-sm font-bold text-ink hover:bg-wash"
                      >
                        <User className="size-4" /> My profile
                      </Link>
                      <Link
                        to="/my-communities"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-sm font-bold text-ink hover:bg-wash"
                      >
                        <Users className="size-4" /> My communities
                      </Link>
                      <Link
                        to="/discover"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-sm font-bold text-ink hover:bg-wash"
                      >
                        <Compass className="size-4" /> Discover people
                      </Link>
                      <Link
                        to="/resources"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-sm font-bold text-ink hover:bg-wash"
                      >
                        <Library className="size-4" /> Resource library
                      </Link>
                      <Link
                        to="/settings"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-sm font-bold text-ink hover:bg-wash"
                      >
                        <Settings className="size-4" /> Settings
                      </Link>
                      {(user.role === 'admin' || user.role === 'moderator') && (
                        <Link
                          to="/admin"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-sm font-bold text-ink hover:bg-wash"
                        >
                          <Shield className="size-4" /> Admin dashboard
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
                        className="flex w-full cursor-pointer items-center gap-2.5 rounded-[10px] px-3 py-2 text-sm font-bold text-muted hover:bg-wash hover:text-ink"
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
                  className="rounded-[10px] px-3 py-2 text-sm font-bold text-ink hover:bg-wash"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  className="rounded-[10px] bg-action px-3.5 py-2 text-sm font-bold text-on-action hover:bg-action-hover hover:text-[#FAF5F0]"
                >
                  Join
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Responsive Grid */}
      <div
        className={`mx-auto grid max-w-[1440px] gap-5 px-4 pt-5 pb-24 sm:px-7 lg:gap-7 lg:px-9 ${gridCols}`}
      >
        {/* Left Sidebar */}
        <aside className="hidden md:block">
          <div className="sticky top-[88px] max-h-[calc(100dvh-100px)] space-y-4 overflow-y-auto px-0.5 pb-3">
            <div>
              <p className="mb-2 hidden px-3 text-[12px] font-bold uppercase tracking-[0.15em] text-muted lg:block">
                Workspace
              </p>
              <nav className="space-y-1">
                {user && (
                  <NavLink to="/home" className={navLinkClass}>
                    <Home className="size-4 shrink-0" />
                    <span className="hidden lg:inline">Home</span>
                  </NavLink>
                )}
                {user && (
                  <NavLink to="/my-hobbies" className={navLinkClass}>
                    <BookOpen className="size-4 shrink-0" />
                    <span className="hidden lg:inline">My Hobbies</span>
                  </NavLink>
                )}
                <NavLink to="/explore" className={navLinkClass}>
                  <Compass className="size-4 shrink-0" />
                  <span className="hidden lg:inline">Explore</span>
                </NavLink>
                {user && (
                  <NavLink to="/my-communities" className={navLinkClass}>
                    <Users className="size-4 shrink-0" />
                    <span className="hidden lg:inline">Communities</span>
                  </NavLink>
                )}
                <NavLink to="/challenges" className={navLinkClass}>
                  <Trophy className="size-4 shrink-0" />
                  <span className="hidden lg:inline">Challenges</span>
                </NavLink>
                {user && (
                  <NavLink to="/saved" className={navLinkClass}>
                    <Bookmark className="size-4 shrink-0" />
                    <span className="hidden lg:inline">Saved</span>
                  </NavLink>
                )}
              </nav>
            </div>

            {user && (
              <>
                <div className="border-t border-edge pt-3">
                  <nav className="space-y-1">
                    <NavLink to="/inbox" className={navLinkClass}>
                      <Inbox className="size-4 shrink-0" />
                      <span className="hidden lg:inline">Inbox</span>
                    </NavLink>
                    <NavLink to="/notifications" className={navLinkClass}>
                      <Bell className="size-4 shrink-0" />
                      <span className="hidden flex-1 lg:inline">Notifications</span>
                      {unreadCount > 0 && (
                        <span className="hidden rounded-full bg-wash px-1.5 py-0.5 text-[11px] font-bold text-ink lg:inline">
                          {unreadCount}
                        </span>
                      )}
                    </NavLink>
                    <NavLink to={`/profile/${user.username}`} className={navLinkClass}>
                      <User className="size-4 shrink-0" />
                      <span className="hidden lg:inline">Profile</span>
                    </NavLink>
                    <NavLink to="/settings" className={navLinkClass}>
                      <Settings className="size-4 shrink-0" />
                      <span className="hidden lg:inline">Settings</span>
                    </NavLink>
                  </nav>
                </div>

                <div className="hidden border-t border-edge pt-3 lg:block">
                  <p className="mb-2 px-3 text-[12px] font-bold uppercase tracking-[0.15em] text-muted">
                    Your Hobby Spaces
                  </p>
                  <div className="space-y-1">
                    {mySpaces.slice(0, 5).map((space) => (
                      <Link
                        key={space.id}
                        to={`/my-hobbies/${space.id}`}
                        className="block truncate rounded-[10px] px-3 py-1.5 text-sm font-medium text-muted hover:bg-wash hover:text-ink"
                      >
                        {space.name}
                      </Link>
                    ))}
                    <Link
                      to="/my-hobbies"
                      className="flex items-center gap-2 rounded-[10px] px-3 py-1.5 text-sm font-bold text-ink hover:bg-wash"
                    >
                      <Plus className="size-3.5" /> Manage spaces
                    </Link>
                    <Link
                      to="/resources"
                      className="flex items-center gap-2 rounded-[10px] px-3 py-1.5 text-sm font-medium text-muted hover:bg-wash hover:text-ink"
                    >
                      <Library className="size-3.5" /> Resource library
                    </Link>
                  </div>
                </div>

                <div className="border-t border-edge pt-3 space-y-2">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(true)}
                    className="flex min-h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-[11px] bg-action px-3 py-2 text-sm font-bold text-on-action transition-colors hover:bg-action-hover hover:text-[#FAF5F0]"
                  >
                    <Plus className="size-4 shrink-0" />
                    <span className="hidden lg:inline">Create Record</span>
                  </button>
                  <Link
                    to={`/profile/${user.username}`}
                    className="hidden items-center gap-2.5 rounded-[10px] px-2 py-1.5 hover:bg-wash lg:flex"
                  >
                    <Avatar src={user.avatar_url} name={user.full_name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-ink">{user.full_name}</p>
                      <p className="truncate text-[11px] text-muted">@{user.username}</p>
                    </div>
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      logout();
                      navigate('/');
                    }}
                    className="flex min-h-10 w-full cursor-pointer items-center gap-3 rounded-[10px] px-3 py-2 text-sm font-bold text-secondary transition-colors hover:bg-wash"
                    aria-label="Log out from sidebar"
                  >
                    <LogOut className="size-4 shrink-0" />
                    <span className="hidden lg:inline">Log out</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </aside>

        {/* Center Content */}
        <main className="min-w-0">{children}</main>

        {/* Optional Right Sidebar */}
        {rightSidebar && (
          <aside className="hidden xl:block">
            <div className="sticky top-[88px] space-y-4">{rightSidebar}</div>
          </aside>
        )}
      </div>

      {/* Mobile Bottom Navigation */}
      {user && (
        <nav
          aria-label="Mobile navigation"
          className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-edge bg-paper py-1.5 md:hidden"
        >
          <NavLink to="/home" className="flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-bold text-muted">
            <Home className="size-5" /> Home
          </NavLink>
          <NavLink to="/my-hobbies" className="flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-bold text-muted">
            <BookOpen className="size-5" /> Hobbies
          </NavLink>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="flex size-10 cursor-pointer items-center justify-center rounded-full bg-action text-on-action"
            aria-label="Add record"
          >
            <Plus className="size-5" />
          </button>
          <NavLink to="/explore" className="flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-bold text-muted">
            <Compass className="size-5" /> Explore
          </NavLink>
          <NavLink to="/inbox" className="flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-bold text-muted">
            <Inbox className="size-5" /> Inbox
          </NavLink>
        </nav>
      )}

      <CreateRecordModal open={createOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
}
