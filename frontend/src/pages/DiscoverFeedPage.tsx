import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, Heart, MessageCircle } from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { Avatar } from '../components/ui/Avatar';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatCalendarDate } from '../utils/date';
import type { Challenge, HobbyRecord, HobbySpace } from '../types';

export function DiscoverFeedPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [records, setRecords] = useState<HobbyRecord[]>([]);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [authPromptOpen, setAuthPromptOpen] = useState(false);

  const { data, isLoading, isFetching, isError } = useQuery({
    queryKey: ['records', 'discover-public', page],
    queryFn: async () =>
      (await api.get(`/records?scope=public&per_page=15&page=${page}`)).data,
  });

  const { data: publicSpacesRes } = useQuery({
    queryKey: ['public-spaces', 'sidebar'],
    queryFn: async () => (await api.get('/spaces/public?per_page=4')).data,
  });

  const { data: challenges = [] } = useQuery<Challenge[]>({
    queryKey: ['challenges', 'sidebar'],
    queryFn: async () => (await api.get('/challenges')).data.data,
  });

  useEffect(() => {
    if (!data) return;
    const incoming: HobbyRecord[] = data.data ?? [];
    if (page === 1) {
      setRecords(incoming);
    } else {
      setRecords((prev) => {
        const seen = new Set(prev.map((r) => r.id));
        return [...prev, ...incoming.filter((r) => !seen.has(r.id))];
      });
    }
  }, [data, page]);

  const likeMutation = useMutation({
    mutationFn: async (r: HobbyRecord) => {
      if (r.liked_by_me) {
        await api.delete(`/records/${r.id}/like`);
      } else {
        await api.post(`/records/${r.id}/like`);
      }
    },
    onSuccess: (_res, r) => {
      setRecords((prev) =>
        prev.map((item) =>
          item.id === r.id
            ? {
                ...item,
                liked_by_me: !item.liked_by_me,
                like_count: item.liked_by_me ? Math.max(0, item.like_count - 1) : item.like_count + 1,
              }
            : item,
        ),
      );
      queryClient.invalidateQueries({ queryKey: ['records', 'discover-public'] });
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (r: HobbyRecord) => {
      if (r.saved_by_me) {
        await api.delete(`/saved/records/${r.id}`);
      } else {
        await api.post(`/saved/records/${r.id}`);
      }
    },
    onSuccess: (_res, r) => {
      setRecords((prev) =>
        prev.map((item) =>
          item.id === r.id ? { ...item, saved_by_me: !item.saved_by_me } : item,
        ),
      );
      queryClient.invalidateQueries({ queryKey: ['saved'] });
    },
  });

  const publicSpaces: HobbySpace[] = publicSpacesRes?.data ?? [];
  const hasNext = Boolean(data?.meta?.has_next);

  const sidebar = (
    <div className="space-y-8 border-l border-edge pl-8">
      {publicSpaces.length > 0 && (
        <section>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">
            Public Hobby Spaces
          </p>
          <ul className="mt-3 divide-y divide-edge/70">
            {publicSpaces.slice(0, 4).map((s) => (
              <li key={s.id} className="py-2.5 first:pt-0">
                <Link
                  to={`/my-hobbies/${s.id}`}
                  className="block font-editorial text-lg font-medium text-ink hover:text-accent"
                >
                  {s.name}
                </Link>
                {s.owner && (
                  <p className="text-xs text-muted">
                    by @{s.owner.username} · {s.record_count} {s.record_count === 1 ? 'entry' : 'entries'}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {challenges.length > 0 && (
        <section>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">
            Community Challenges
          </p>
          <ul className="mt-3 divide-y divide-edge/70">
            {challenges.slice(0, 3).map((c) => (
              <li key={c.id} className="py-2.5 first:pt-0">
                <Link
                  to={`/challenges/${c.id}`}
                  className="block text-sm font-semibold text-ink hover:text-accent"
                >
                  {c.title}
                </Link>
                <p className="text-xs text-muted">{c.hobby_name}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );

  return (
    <AppShell rightSidebar={sidebar}>
      <div className="space-y-8">
        <header className="border-b border-edge pb-6">
          <h1 className="font-editorial text-4xl font-medium tracking-[-0.035em] text-ink sm:text-5xl">
            Discover<span className="text-accent">.</span>
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
            What people are making, practicing, and documenting across their hobbies.
          </p>
        </header>

        {isLoading && records.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted">Loading community entries…</p>
        ) : isError ? (
          <div className="border-t border-edge py-12 text-center text-sm text-muted">
            Could not load community entries right now.
          </div>
        ) : records.length === 0 ? (
          <div className="py-12 text-center text-sm text-muted">
            No public hobby records shared yet.
          </div>
        ) : (
          <div className="divide-y divide-edge">
            {records.map((r) => {
              const hasMedia = r.media.length > 0;
              return (
                <article key={r.id} className="py-8 first:pt-2">
                  {/* Meta Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                    <div className="flex flex-wrap items-center gap-2">
                      {r.author && (
                        <Link
                          to={`/profile/${r.author.username}`}
                          className="inline-flex items-center gap-2 font-semibold text-ink hover:text-accent"
                        >
                          <Avatar src={r.author.avatar_url} name={r.author.full_name} size="sm" />
                          <span>@{r.author.username}</span>
                        </Link>
                      )}
                      {r.hobby_space_name && (
                        <>
                          <span>in</span>
                          <Link
                            to={`/my-hobbies/${r.hobby_space_id}`}
                            className="font-semibold text-ink underline decoration-edge underline-offset-4 hover:decoration-accent"
                          >
                            {r.hobby_space_name}
                          </Link>
                        </>
                      )}
                    </div>
                    {r.activity_date && (
                      <time className="font-medium text-muted">
                        {formatCalendarDate(r.activity_date)}
                      </time>
                    )}
                  </div>

                  {/* Editorial Content */}
                  <div className="mt-3 space-y-3">
                    {r.title && (
                      <Link to={`/records/${r.id}`} className="block">
                        <h2 className="font-editorial text-2xl font-medium tracking-[-0.025em] text-ink hover:text-accent sm:text-[28px]">
                          {r.title}
                        </h2>
                      </Link>
                    )}

                    {r.notes && (
                      <p
                        className={`whitespace-pre-line leading-[1.65] text-ink/90 ${
                          hasMedia ? 'text-[15px]' : 'max-w-2xl text-[16px]'
                        }`}
                      >
                        {r.notes}
                      </p>
                    )}

                    {hasMedia && (
                      <div
                        className={`mt-4 grid gap-3 ${
                          r.media.length === 1 ? 'grid-cols-1' : 'sm:grid-cols-2'
                        }`}
                      >
                        {r.media.map((m) =>
                          m.media_type === 'video' ? (
                            <video
                              key={m.id}
                              src={m.url}
                              controls
                              className="max-h-[460px] w-full rounded-xl bg-wash object-cover"
                            />
                          ) : (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setLightboxUrl(m.url)}
                              className="block w-full cursor-zoom-in overflow-hidden rounded-xl bg-wash"
                            >
                              <img
                                src={m.url}
                                alt={r.title || 'Hobby creation'}
                                className={`w-full object-cover transition-transform duration-300 hover:scale-[1.01] ${
                                  r.media.length === 1 ? 'max-h-[480px]' : 'h-72'
                                }`}
                              />
                            </button>
                          ),
                        )}
                      </div>
                    )}

                    {r.tags.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {r.tags.map((t) => (
                          <Link
                            key={t}
                            to={`/search?q=${encodeURIComponent(t)}`}
                            className="text-xs font-medium text-muted hover:text-ink"
                          >
                            #{t}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Subtle Interaction Row */}
                  <div className="mt-4 flex items-center justify-between pt-1">
                    <div className="flex items-center gap-4 text-xs font-medium text-muted">
                      <button
                        type="button"
                        onClick={() => (user ? likeMutation.mutate(r) : setAuthPromptOpen(true))}
                        className={`inline-flex cursor-pointer items-center gap-1.5 transition-colors hover:text-ink ${
                          r.liked_by_me ? 'font-bold text-accent' : ''
                        }`}
                      >
                        <Heart className={`size-4 ${r.liked_by_me ? 'fill-current' : ''}`} />
                        <span>{r.like_count}</span>
                      </button>

                      <Link
                        to={`/records/${r.id}`}
                        className="inline-flex items-center gap-1.5 hover:text-ink"
                      >
                        <MessageCircle className="size-4" />
                        <span>{r.comment_count}</span>
                      </Link>
                    </div>

                    <button
                      type="button"
                      onClick={() => (user ? saveMutation.mutate(r) : setAuthPromptOpen(true))}
                      aria-label="Save record"
                      className={`inline-flex cursor-pointer items-center gap-1 text-xs font-medium transition-colors hover:text-ink ${
                        r.saved_by_me ? 'text-accent' : 'text-muted'
                      }`}
                    >
                      <Bookmark className={`size-4 ${r.saved_by_me ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {hasNext && (
          <div className="flex justify-center border-t border-edge pt-8">
            <Button
              variant="outline"
              disabled={isFetching}
              onClick={() => setPage((p) => p + 1)}
            >
              {isFetching ? 'Loading…' : 'Load more entries'}
            </Button>
          </div>
        )}
      </div>

      {/* Lightbox */}
      <Modal open={Boolean(lightboxUrl)} onClose={() => setLightboxUrl(null)} maxWidth="max-w-3xl">
        {lightboxUrl && (
          <img
            src={lightboxUrl}
            alt="Full view"
            className="max-h-[82dvh] w-full rounded-xl object-contain"
          />
        )}
      </Modal>

      {/* Sign-in Prompt for Guests */}
      <Modal
        open={authPromptOpen}
        onClose={() => setAuthPromptOpen(false)}
        title="Sign in to interact"
      >
        <p className="text-sm text-muted">
          Create a free account or sign in to like, comment on, or save hobby entries.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setAuthPromptOpen(false)}>
            Keep browsing
          </Button>
          <Button variant="primary" onClick={() => navigate('/login')}>
            Sign in
          </Button>
        </div>
      </Modal>
    </AppShell>
  );
}
