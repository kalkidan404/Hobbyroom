import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Compass,
  FolderKanban,
  Globe,
  Heart,
  MessageCircle,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { CreateSpaceModal } from '../components/domain/CreateSpaceModal';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import type { Category, Hobby, HobbyRecord, HobbySpace, UserSummary } from '../types';

interface DiscoverCreator extends UserSummary {
  hobbies?: { id: number; name: string; slug: string }[];
  is_following?: boolean;
}

export function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [spaceModalOpen, setSpaceModalOpen] = useState(false);

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ['categories'],
    queryFn: async () => (await api.get('/categories')).data.data,
  });

  const { data: hobbies = [], isLoading: hobbiesLoading } = useQuery<Hobby[]>({
    queryKey: ['hobbies'],
    queryFn: async () => (await api.get('/hobbies')).data.data,
  });

  const { data: publicRecordsRes, isLoading: recordsLoading } = useQuery({
    queryKey: ['records', 'public-home'],
    queryFn: async () => (await api.get('/records?scope=public&per_page=6')).data,
  });

  const { data: publicSpacesRes, isLoading: spacesLoading } = useQuery({
    queryKey: ['public-spaces-home'],
    queryFn: async () => (await api.get('/spaces/public?per_page=4')).data,
  });

  const { data: creators = [] } = useQuery<DiscoverCreator[]>({
    queryKey: ['discover-creators-home'],
    queryFn: async () => (await api.get('/users?tab=suggested&per_page=4')).data.data,
  });

  const likeRecord = useMutation({
    mutationFn: async (r: HobbyRecord) => {
      if (r.liked_by_me) {
        await api.delete(`/records/${r.id}/like`);
      } else {
        await api.post(`/records/${r.id}/like`);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['records', 'public-home'] });
    },
  });

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    navigate(trimmed ? `/explore?q=${encodeURIComponent(trimmed)}` : '/explore');
  };

  const publicRecords: HobbyRecord[] = publicRecordsRes?.data ?? [];
  const publicSpaces: HobbySpace[] = publicSpacesRes?.data ?? [];

  return (
    <AppShell>
      <div className="space-y-10 pb-8">
        {/* A. Hero / Welcome Section */}
        <section className="overflow-hidden rounded-[19px] bg-plum p-6 text-blossom sm:p-9">
          <div className="grid items-center gap-8 lg:grid-cols-[1.25fr_0.75fr]">
            <div>
              <p className="text-[12px] font-bold uppercase tracking-[0.16em] text-decant">
                Hobbyroom · Make things. Grow together.
              </p>
              <h1 className="mt-2.5 font-editorial text-4xl font-medium leading-[1.02] tracking-[-0.035em] sm:text-[48px]">
                {user
                  ? `Welcome back, ${user.full_name.split(' ')[0]}.`
                  : 'A quiet corner for what you love making.'}
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-blossom/90 sm:text-[15px]">
                People here make things, explore interests, learn, experiment, and share what
                they love. Document your own hobbies privately—or wander through what others are
                creating.
              </p>

              {/* Prominent Search */}
              <form
                onSubmit={handleSearchSubmit}
                className="mt-6 flex items-center gap-2 rounded-[12px] border border-decant/40 bg-paper px-3.5 py-1.5 text-ink"
              >
                <Search className="size-4 shrink-0 text-muted" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search hobbies, creators, public Hobby Spaces, and projects…"
                  className="min-h-10 w-full bg-transparent text-sm text-ink placeholder:text-muted focus:outline-none"
                />
                <Button type="submit" variant="primary" size="sm">
                  Search
                </Button>
              </form>

              {/* Primary Discovery & Space CTAs */}
              <div className="mt-5 flex flex-wrap items-center gap-3">
                {user ? (
                  <>
                    <Button variant="soft" onClick={() => setSpaceModalOpen(true)}>
                      <Plus className="size-4" /> Start a Hobby Space
                    </Button>
                    <Link to="/my-hobbies">
                      <Button
                        variant="outline"
                        className="border-decant/60 text-blossom hover:bg-night/30"
                      >
                        Open My Hobbies
                      </Button>
                    </Link>
                  </>
                ) : (
                  <>
                    <Link to="/register">
                      <Button variant="soft">
                        <Plus className="size-4" /> Start your Hobby Space
                      </Button>
                    </Link>
                    <Link to="/explore">
                      <Button
                        variant="outline"
                        className="border-decant/60 text-blossom hover:bg-night/30"
                      >
                        Browse all hobbies
                      </Button>
                    </Link>
                  </>
                )}
              </div>
            </div>

            {/* Visual Warm Collage */}
            <div className="hidden grid-cols-2 gap-3 lg:grid">
              <img
                src="https://images.unsplash.com/photo-1513364776144-60967b0f800f?w=600&q=80"
                alt="Watercolour sketchbook"
                className="row-span-2 h-64 w-full rounded-[14px] object-cover"
              />
              <img
                src="https://images.unsplash.com/photo-1565193566173-7a0ee3dbe261?w=500&q=80"
                alt="Pottery wheel"
                className="h-[122px] w-full rounded-[14px] object-cover"
              />
              <img
                src="https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=500&q=80"
                alt="Analog camera"
                className="h-[122px] w-full rounded-[14px] object-cover"
              />
            </div>
          </div>

          {/* Category Shortcuts */}
          {categories.length > 0 && (
            <div className="mt-7 flex flex-wrap items-center gap-2 border-t border-decant/25 pt-5">
              <span className="mr-1 text-[11px] font-bold uppercase tracking-[0.14em] text-decant">
                Explore by interest
              </span>
              {categories.slice(0, 8).map((cat) => (
                <Link
                  key={cat.id}
                  to={`/explore/categories/${cat.slug}`}
                  className="inline-flex min-h-9 items-center rounded-full bg-night/35 px-3.5 text-xs font-bold text-blossom transition-colors hover:bg-decant hover:text-night"
                >
                  {cat.name}
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* B. Explore Hobbies (Visual Editorial Grid) */}
        <section>
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[12px] font-bold uppercase tracking-[0.15em] text-muted">
                Curiosity & craft
              </p>
              <h2 className="mt-1 font-editorial text-3xl font-medium tracking-[-0.035em] text-ink">
                Explore Hobbies
              </h2>
            </div>
            <Link
              to="/explore"
              className="inline-flex items-center gap-1 text-sm font-bold text-ink hover:underline"
            >
              View all hobbies <ArrowRight className="size-4" />
            </Link>
          </div>

          {hobbiesLoading ? (
            <Card className="p-8 text-center text-sm text-muted">Loading hobbies…</Card>
          ) : hobbies.length === 0 ? (
            <EmptyState
              icon={<Compass className="size-6" />}
              title="No hobbies listed yet"
              description="Start your own custom Hobby Space to bring an interest to life."
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-12">
              {hobbies.slice(0, 5).map((hobby, idx) => {
                const isLead = idx === 0;
                const colClass = isLead
                  ? 'sm:col-span-2 lg:col-span-6 lg:row-span-2'
                  : 'lg:col-span-3';
                const explorerCount =
                  (hobby.explorer_count ?? 0) + (hobby.community_count ?? 0);

                return (
                  <Link
                    key={hobby.id}
                    to={`/hobbies/${hobby.slug}`}
                    className={`group block ${colClass}`}
                  >
                    <Card className="flex h-full flex-col">
                      <div
                        className={`overflow-hidden bg-wash ${
                          isLead ? 'h-56 sm:h-72 lg:h-80' : 'h-36'
                        }`}
                      >
                        {hobby.cover_url ? (
                          <img
                            src={hobby.cover_url}
                            alt={hobby.name}
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center bg-decant/30 font-editorial text-4xl text-plum">
                            {hobby.name[0]}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-1 flex-col p-4 sm:p-5">
                        {hobby.category_name && (
                          <div>
                            <Badge>{hobby.category_name}</Badge>
                          </div>
                        )}
                        <h3
                          className={`mt-2 font-editorial font-medium tracking-[-0.03em] text-ink group-hover:underline ${
                            isLead ? 'text-2xl sm:text-3xl' : 'text-xl'
                          }`}
                        >
                          {hobby.name}
                        </h3>
                        <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted line-clamp-2">
                          {hobby.description}
                        </p>
                        <p className="mt-3 text-xs font-bold text-ink">
                          {explorerCount > 0
                            ? `${explorerCount} ${explorerCount === 1 ? 'person' : 'people'} exploring`
                            : 'Open to explore'}
                        </p>
                      </div>
                    </Card>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* C. Recently Shared (Image-Forward Discovery Gallery) */}
        <section>
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[12px] font-bold uppercase tracking-[0.15em] text-muted">
                From the community
              </p>
              <h2 className="mt-1 font-editorial text-3xl font-medium tracking-[-0.035em] text-ink">
                Recently Shared
              </h2>
            </div>
            <Link
              to="/explore?tab=records"
              className="inline-flex items-center gap-1 text-sm font-bold text-ink hover:underline"
            >
              Browse public records <ArrowRight className="size-4" />
            </Link>
          </div>

          {recordsLoading ? (
            <Card className="p-8 text-center text-sm text-muted">Loading shared work…</Card>
          ) : publicRecords.length === 0 ? (
            <EmptyState
              icon={<Sparkles className="size-6" />}
              title="No public records shared yet"
              description="When makers choose to share a record publicly, their paintings, photos, and experiments appear here."
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {publicRecords.map((rec) => {
                const leadMedia = rec.media[0];
                return (
                  <Card key={rec.id} className="flex flex-col">
                    {leadMedia && (
                      <Link
                        to={`/records/${rec.id}`}
                        className="block h-52 overflow-hidden bg-wash"
                      >
                        {leadMedia.media_type === 'video' ? (
                          <video
                            src={leadMedia.url}
                            className="h-full w-full object-cover"
                            muted
                          />
                        ) : (
                          <img
                            src={leadMedia.url}
                            alt={rec.title || 'Shared hobby record'}
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                          />
                        )}
                      </Link>
                    )}

                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {rec.hobby_space_name && (
                          <Link to={`/my-hobbies/${rec.hobby_space_id}`}>
                            <Badge>{rec.hobby_space_name}</Badge>
                          </Link>
                        )}
                        {rec.record_type && <Badge>{rec.record_type}</Badge>}
                      </div>

                      <Link to={`/records/${rec.id}`} className="mt-2.5 block">
                        <h3 className="font-editorial text-xl font-medium tracking-[-0.025em] text-ink hover:underline">
                          {rec.title || 'Untitled record'}
                        </h3>
                      </Link>
                      {rec.notes && (
                        <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted line-clamp-3">
                          {rec.notes}
                        </p>
                      )}

                      <div className="mt-4 flex items-center justify-between border-t border-edge pt-3">
                        {rec.author && (
                          <Link
                            to={`/profile/${rec.author.username}`}
                            className="flex min-w-0 items-center gap-2 text-xs font-bold text-ink hover:underline"
                          >
                            <Avatar
                              src={rec.author.avatar_url}
                              name={rec.author.full_name}
                              size="sm"
                            />
                            <span className="truncate">{rec.author.full_name}</span>
                          </Link>
                        )}

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={!user || likeRecord.isPending}
                            onClick={() => likeRecord.mutate(rec)}
                            className={`flex min-h-8 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs font-bold hover:bg-wash ${
                              rec.liked_by_me ? 'text-plum dark:text-blossom' : 'text-muted'
                            }`}
                            aria-label="Like record"
                          >
                            <Heart
                              className={`size-3.5 ${rec.liked_by_me ? 'fill-current' : ''}`}
                            />
                            <span>{rec.like_count}</span>
                          </button>
                          <Link
                            to={`/records/${rec.id}`}
                            className="flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs font-bold text-muted hover:bg-wash hover:text-ink"
                            aria-label="Comments"
                          >
                            <MessageCircle className="size-3.5" />
                            <span>{rec.comment_count}</span>
                          </Link>
                        </div>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </section>

        {/* D. Popular / Interesting Hobby Spaces */}
        <section>
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[12px] font-bold uppercase tracking-[0.15em] text-muted">
                Open notebooks & studios
              </p>
              <h2 className="mt-1 font-editorial text-3xl font-medium tracking-[-0.035em] text-ink">
                Hobby Spaces to Explore
              </h2>
            </div>
            <Link
              to="/explore?tab=spaces"
              className="inline-flex items-center gap-1 text-sm font-bold text-ink hover:underline"
            >
              All public spaces <ArrowRight className="size-4" />
            </Link>
          </div>

          {spacesLoading ? (
            <Card className="p-8 text-center text-sm text-muted">Loading Hobby Spaces…</Card>
          ) : publicSpaces.length === 0 ? (
            <EmptyState
              icon={<Globe className="size-6" />}
              title="No public Hobby Spaces yet"
              description="Make a Hobby Space public whenever you want to share your archive with others."
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {publicSpaces.map((space) => (
                <Card key={space.id} className="grid overflow-hidden sm:grid-cols-[170px_1fr]">
                  <Link
                    to={`/my-hobbies/${space.id}`}
                    className="block h-40 bg-wash sm:h-full"
                  >
                    {space.cover_url ? (
                      <img
                        src={space.cover_url}
                        alt={space.name}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center bg-decant/30 font-editorial text-4xl text-plum">
                        {space.name[0]}
                      </div>
                    )}
                  </Link>
                  <div className="flex flex-col p-5">
                    <div className="flex items-center justify-between gap-2">
                      <Badge>
                        <Globe className="size-3" /> Public Space
                      </Badge>
                      <span className="text-xs font-bold text-muted">
                        {space.record_count} {space.record_count === 1 ? 'record' : 'records'}
                      </span>
                    </div>
                    <Link to={`/my-hobbies/${space.id}`} className="mt-2 block">
                      <h3 className="font-editorial text-2xl font-medium tracking-[-0.03em] text-ink hover:underline">
                        {space.name}
                      </h3>
                    </Link>
                    <p className="mt-1 flex-1 text-sm text-muted line-clamp-2">
                      {space.description}
                    </p>
                    <div className="mt-3 flex items-center justify-between pt-2 text-xs">
                      {space.owner && (
                        <Link
                          to={`/profile/${space.owner.username}`}
                          className="font-bold text-ink hover:underline"
                        >
                          by {space.owner.full_name}
                        </Link>
                      )}
                      {space.project_count > 0 && (
                        <span className="inline-flex items-center gap-1 font-bold text-muted">
                          <FolderKanban className="size-3.5" /> {space.project_count} projects
                        </span>
                      )}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>

        {/* E. Creators to Discover */}
        <section>
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[12px] font-bold uppercase tracking-[0.15em] text-muted">
                Makers & learners
              </p>
              <h2 className="mt-1 font-editorial text-3xl font-medium tracking-[-0.035em] text-ink">
                Creators to Discover
              </h2>
            </div>
            <Link
              to="/discover"
              className="inline-flex items-center gap-1 text-sm font-bold text-ink hover:underline"
            >
              Find more creators <ArrowRight className="size-4" />
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {creators.map((c) => (
              <Card key={c.id} className="flex flex-col p-5">
                <Link to={`/profile/${c.username}`} className="flex items-center gap-3">
                  <Avatar src={c.avatar_url} name={c.full_name} />
                  <div className="min-w-0">
                    <p className="truncate font-bold text-ink hover:underline">{c.full_name}</p>
                    <p className="truncate text-xs text-muted">@{c.username}</p>
                  </div>
                </Link>
                <p className="mt-3 flex-1 text-sm leading-relaxed text-muted line-clamp-2">
                  {c.bio || 'Documenting hobbies and experiments on Hobbyroom.'}
                </p>
                {c.hobbies && c.hobbies.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {c.hobbies.slice(0, 3).map((h) => (
                      <Link key={h.id} to={`/hobbies/${h.slug}`}>
                        <Badge>{h.name}</Badge>
                      </Link>
                    ))}
                  </div>
                )}
              </Card>
            ))}
          </div>
        </section>
      </div>

      <CreateSpaceModal open={spaceModalOpen} onClose={() => setSpaceModalOpen(false)} />
    </AppShell>
  );
}
