import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bookmark,
  Check,
  FolderKanban,
  Heart,
  ImagePlus,
  MessageCircle,
  PenLine,
  Search,
  Share2,
  Sparkles,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { ProgressBar } from '../components/ui/ProgressBar';
import { CreateSpaceModal } from '../components/domain/CreateSpaceModal';
import { CreateRecordModal } from '../components/domain/CreateRecordModal';
import { useAuth } from '../context/AuthContext';
import { api, getApiError, uploadMediaFile } from '../services/api';
import type {
  Community,
  Hobby,
  HobbyRecord,
  HobbySpace,
  PostMedia,
  UserSummary,
} from '../types';

interface DiscoverCreator extends UserSummary {
  hobbies?: { id: number; name: string; slug: string }[];
  is_following?: boolean;
}

type FeedTab = 'for-you' | 'following' | 'latest';

const TOPIC_FILTERS = [
  { id: 'all', label: 'All Hobbies', keywords: [] as string[] },
  { id: 'art', label: 'Art & Design', keywords: ['art', 'paint', 'watercolour', 'watercolor', 'draw', 'sketch', 'design'] },
  { id: 'crafts', label: 'Crafts', keywords: ['craft', 'pottery', 'knit', 'crochet', 'sew', 'mend', 'wood', 'ceramic'] },
  { id: 'music', label: 'Music', keywords: ['music', 'guitar', 'piano', 'song', 'synth', 'violin'] },
  { id: 'photography', label: 'Photography', keywords: ['photo', '35mm', 'film', 'camera', 'portrait', 'darkroom'] },
  { id: 'cooking', label: 'Cooking', keywords: ['cook', 'bake', 'pasta', 'sourdough', 'recipe', 'kitchen'] },
  { id: 'gardening', label: 'Gardening', keywords: ['garden', 'plant', 'herb', 'botanical', 'soil'] },
  { id: 'tech', label: 'Technology', keywords: ['code', 'coding', 'keyboard', 'tech', 'electronics', 'diy'] },
  { id: 'learning', label: 'Learning', keywords: ['learn', 'language', 'french', 'japanese', 'study', 'write', 'writing'] },
  { id: 'other', label: 'Other', keywords: ['chess', 'climb', 'boulder', 'read'] },
];

export function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [feedTab, setFeedTab] = useState<FeedTab>('for-you');
  const [topicFilter, setTopicFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<number | null>(null);

  // Composer state
  const [spaceId, setSpaceId] = useState<string>('');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [media, setMedia] = useState<Omit<PostMedia, 'id' | 'sort_order'>[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [composerError, setComposerError] = useState('');
  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [spaceModalOpen, setSpaceModalOpen] = useState(false);

  const scopeParam = feedTab === 'following' && user ? 'following' : 'public';

  const { data: mySpaces = [] } = useQuery<HobbySpace[]>({
    queryKey: ['my-spaces'],
    queryFn: async () => (await api.get('/spaces')).data.data,
    enabled: Boolean(user),
  });

  const activeSpaceId = spaceId || (mySpaces[0] ? String(mySpaces[0].id) : '');

  const { data: recordsRes, isLoading: recordsLoading } = useQuery({
    queryKey: ['records', 'home-feed', scopeParam, searchQuery],
    queryFn: async () => {
      const params = new URLSearchParams({
        scope: scopeParam,
        per_page: '18',
      });
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      return (await api.get(`/records?${params.toString()}`)).data;
    },
  });

  const { data: hobbies = [] } = useQuery<Hobby[]>({
    queryKey: ['hobbies'],
    queryFn: async () => (await api.get('/hobbies')).data.data,
  });

  const { data: creators = [] } = useQuery<DiscoverCreator[]>({
    queryKey: ['discover-creators-home'],
    queryFn: async () => (await api.get('/users?tab=suggested&per_page=4')).data.data,
  });

  const { data: communitiesRes } = useQuery({
    queryKey: ['popular-communities-home'],
    queryFn: async () => (await api.get('/communities?per_page=3')).data,
  });

  const { data: publicSpacesRes } = useQuery({
    queryKey: ['public-spaces-home'],
    queryFn: async () => (await api.get('/spaces/public?per_page=3')).data,
  });

  const publishRecord = useMutation({
    mutationFn: async () =>
      api.post('/records', {
        hobby_space_id: Number(activeSpaceId),
        title: title.trim() || undefined,
        notes: notes.trim(),
        visibility: 'public',
        media,
      }),
    onSuccess: () => {
      setTitle('');
      setNotes('');
      setMedia([]);
      setComposerError('');
      queryClient.invalidateQueries({ queryKey: ['records'] });
      queryClient.invalidateQueries({ queryKey: ['my-spaces'] });
    },
    onError: (err) => setComposerError(getApiError(err)),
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
      queryClient.invalidateQueries({ queryKey: ['records', 'home-feed'] });
    },
  });

  const saveRecord = useMutation({
    mutationFn: async (r: HobbyRecord) => {
      if (r.saved_by_me) {
        await api.delete(`/saved/records/${r.id}`);
      } else {
        await api.post(`/saved/records/${r.id}`);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['records', 'home-feed'] });
      queryClient.invalidateQueries({ queryKey: ['saved'] });
    },
  });

  const followUser = useMutation({
    mutationFn: async (creator: DiscoverCreator) => {
      if (creator.is_following) {
        await api.delete(`/users/${creator.username}/follow`);
      } else {
        await api.post(`/users/${creator.username}/follow`);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['discover-creators-home'] });
    },
  });

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploading(true);
    setUploadProgress(0);
    setComposerError('');
    try {
      const uploaded: Omit<PostMedia, 'id' | 'sort_order'>[] = [];
      for (const file of files) {
        const res = await uploadMediaFile(file, 'records', setUploadProgress);
        uploaded.push(res);
      }
      setMedia((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setComposerError(getApiError(err, 'Media upload failed.'));
    } finally {
      setUploading(false);
    }
  };

  const handleShare = (recordId: number) => {
    const url = `${window.location.origin}/records/${recordId}`;
    navigator.clipboard?.writeText(url).catch(() => undefined);
    setCopiedId(recordId);
    setTimeout(() => setCopiedId((prev) => (prev === recordId ? null : prev)), 1800);
  };

  const rawRecords: HobbyRecord[] = recordsRes?.data ?? [];
  const filteredRecords = useMemo(() => {
    const list = [...rawRecords];
    if (feedTab === 'latest') {
      list.sort((a, b) => b.created_at.localeCompare(a.created_at));
    }
    if (topicFilter === 'all') return list;
    const topic = TOPIC_FILTERS.find((t) => t.id === topicFilter);
    if (!topic || topic.keywords.length === 0) return list;
    return list.filter((r) => {
      const haystack = `${r.title} ${r.notes} ${r.hobby_space_name ?? ''} ${r.tags.join(' ')}`.toLowerCase();
      return topic.keywords.some((kw) => haystack.includes(kw));
    });
  }, [rawRecords, feedTab, topicFilter]);

  const communities: Community[] = communitiesRes?.data ?? [];
  const publicSpaces: HobbySpace[] = publicSpacesRes?.data ?? [];
  const trendingHobbies = hobbies.slice(0, 5);

  const discoverSidebar = (
    <div className="space-y-5">
      {/* Trending Hobbies */}
      <Card className="p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-muted">
            Trending Hobbies
          </h2>
          <Link to="/explore" className="text-xs font-bold text-accent hover:underline">
            Explore
          </Link>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {trendingHobbies.map((h) => (
            <Link
              key={h.id}
              to={`/hobbies/${h.slug}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-edge bg-wash px-2.5 py-1 text-xs font-bold text-ink transition-colors hover:border-accent"
            >
              <span>{h.name}</span>
              <span className="text-[11px] font-normal text-muted">{h.explorer_count}</span>
            </Link>
          ))}
        </div>
      </Card>

      {/* People to Discover */}
      <Card className="p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-muted">
            People to Discover
          </h2>
          <Link to="/discover" className="text-xs font-bold text-accent hover:underline">
            See all
          </Link>
        </div>
        <div className="mt-3 space-y-3">
          {creators.map((c) => (
            <div key={c.id} className="flex items-center justify-between gap-2.5">
              <Link to={`/profile/${c.username}`} className="flex min-w-0 items-center gap-2.5">
                <Avatar src={c.avatar_url} name={c.full_name} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-ink">{c.full_name}</p>
                  <p className="truncate text-[11px] text-muted">
                    @{c.username}
                    {c.hobbies?.[0] ? ` · ${c.hobbies[0].name}` : ''}
                  </p>
                </div>
              </Link>
              <button
                type="button"
                onClick={() => {
                  if (!user) {
                    navigate('/login');
                    return;
                  }
                  followUser.mutate(c);
                }}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-[9px] px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  c.is_following
                    ? 'border border-edge bg-wash text-ink'
                    : 'bg-action text-on-action hover:bg-action-hover hover:text-on-action'
                }`}
              >
                {!c.is_following && <UserPlus className="size-3" />}
                {c.is_following ? 'Following' : 'Follow'}
              </button>
            </div>
          ))}
        </div>
      </Card>

      {/* Popular Communities */}
      <Card className="p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-muted">
            Popular Communities
          </h2>
          <Link to="/explore?tab=communities" className="text-xs font-bold text-accent hover:underline">
            Browse
          </Link>
        </div>
        <div className="mt-3 space-y-2.5">
          {communities.map((comm) => (
            <Link
              key={comm.id}
              to={`/communities/${comm.slug}`}
              className="block rounded-[10px] border border-edge bg-wash/60 px-3 py-2 transition-colors hover:border-accent"
            >
              <p className="truncate text-xs font-bold text-ink">{comm.name}</p>
              <p className="mt-0.5 text-[11px] text-muted">
                {comm.hobby_name ?? 'Community'} · {comm.member_count} members
              </p>
            </Link>
          ))}
        </div>
      </Card>

      {/* Suggested Hobby Spaces */}
      <Card className="p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-muted">
            Suggested Spaces
          </h2>
          <Link to="/explore?tab=spaces" className="text-xs font-bold text-accent hover:underline">
            View
          </Link>
        </div>
        <div className="mt-3 space-y-2.5">
          {publicSpaces.map((space) => (
            <Link
              key={space.id}
              to={`/my-hobbies/${space.id}`}
              className="flex items-center gap-2.5 rounded-[10px] border border-edge bg-wash/60 p-2 transition-colors hover:border-accent"
            >
              {space.cover_url ? (
                <img
                  src={space.cover_url}
                  alt={space.name}
                  className="size-10 shrink-0 rounded-lg object-cover"
                />
              ) : (
                <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface-alt text-muted">
                  <Sparkles className="size-4" />
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-ink">{space.name}</p>
                <p className="truncate text-[11px] text-muted">
                  {space.owner ? `@${space.owner.username}` : 'Public space'} · {space.record_count} records
                </p>
              </div>
            </Link>
          ))}
        </div>
      </Card>
    </div>
  );

  return (
    <AppShell rightSidebar={discoverSidebar}>
      <div className="mx-auto max-w-[760px] space-y-6 pb-8">
        {/* Community Header */}
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-editorial text-3xl font-medium tracking-[-0.03em] text-ink sm:text-[36px]">
              Community
            </h1>
            <p className="mt-1 text-sm text-muted">
              See what everyone&apos;s making, learning, and discovering.
            </p>
          </div>
          {user && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRecordModalOpen(true)}
            >
              <PenLine className="size-3.5" /> Write a record
            </Button>
          )}
        </header>

        {/* Prominent Post / Record Composer */}
        {user ? (
          <Card className="p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <Avatar src={user.avatar_url} name={user.full_name} size="md" />
              <div className="min-w-0 flex-1 space-y-3">
                {mySpaces.length === 0 ? (
                  <div className="rounded-[12px] border border-edge bg-wash px-4 py-3 text-sm text-ink">
                    Create a personal Hobby Space first so your records have a home.
                    <div className="mt-2">
                      <Button size="sm" onClick={() => setSpaceModalOpen(true)}>
                        Create Hobby Space
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Optional title (e.g., First attempt at wet-on-wet skies)"
                      className="w-full rounded-[10px] border border-edge bg-wash/60 px-3 py-2 text-sm font-semibold text-ink placeholder:font-normal placeholder:text-muted focus:border-accent focus:outline-none"
                    />
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="What have you been working on?"
                      className="w-full resize-none rounded-[10px] border border-edge bg-wash/60 px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none"
                    />

                    {uploading && <ProgressBar value={uploadProgress} />}

                    {media.length > 0 && (
                      <div className="grid grid-cols-3 gap-2">
                        {media.map((m, idx) => (
                          <div
                            key={`${m.url}-${idx}`}
                            className="relative overflow-hidden rounded-[10px] border border-edge bg-wash"
                          >
                            {m.media_type === 'video' ? (
                              <video src={m.url} className="h-24 w-full object-cover" />
                            ) : (
                              <img src={m.url} alt="" className="h-24 w-full object-cover" />
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setMedia((prev) => prev.filter((_, i) => i !== idx))
                              }
                              aria-label="Remove attachment"
                              className="absolute right-1 top-1 flex size-6 cursor-pointer items-center justify-center rounded-full bg-night/80 text-white"
                            >
                              <X className="size-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {composerError && (
                      <p className="text-xs font-semibold text-secondary">{composerError}</p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-edge pt-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border border-edge bg-wash px-3 py-1.5 text-xs font-bold text-ink hover:border-accent">
                          <ImagePlus className="size-3.5" />
                          <span>Photos / Videos</span>
                          <input
                            type="file"
                            accept="image/*,video/*"
                            multiple
                            onChange={handleUpload}
                            className="hidden"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setRecordModalOpen(true)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border border-edge bg-wash px-3 py-1.5 text-xs font-bold text-ink hover:border-accent"
                        >
                          <Video className="size-3.5" /> Write a record
                        </button>
                        <select
                          aria-label="Select Hobby Space"
                          value={activeSpaceId}
                          onChange={(e) => setSpaceId(e.target.value)}
                          className="rounded-[10px] border border-edge bg-wash px-2.5 py-1.5 text-xs font-bold text-ink focus:border-accent focus:outline-none"
                        >
                          {mySpaces.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <Button
                        size="sm"
                        disabled={
                          uploading ||
                          publishRecord.isPending ||
                          (!title.trim() && !notes.trim() && media.length === 0)
                        }
                        onClick={() => publishRecord.mutate()}
                      >
                        {publishRecord.isPending ? 'Posting…' : 'Post'}
                      </Button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </Card>
        ) : (
          <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div>
              <p className="font-editorial text-lg font-medium text-ink">
                Share what you&apos;re making, learning, and exploring.
              </p>
              <p className="mt-0.5 text-xs text-muted">
                Hobbyroom · Make things. Grow together.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link to="/login">
                <Button variant="outline" size="sm">
                  Sign in
                </Button>
              </Link>
              <Link to="/register">
                <Button size="sm">Join Hobbyroom</Button>
              </Link>
            </div>
          </Card>
        )}

        {/* Feed Tabs + Search + Topic Filter */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-edge pb-3">
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'for-you', label: 'For You' },
                  { id: 'following', label: 'Following' },
                  { id: 'latest', label: 'Latest' },
                ] as { id: FeedTab; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (tab.id === 'following' && !user) {
                      navigate('/login');
                      return;
                    }
                    setFeedTab(tab.id);
                  }}
                  className={`cursor-pointer rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
                    feedTab === tab.id
                      ? 'bg-action text-on-action'
                      : 'bg-surface text-muted hover:bg-wash hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex w-full items-center gap-2 rounded-[10px] border border-edge bg-surface px-3 py-1.5 sm:w-64">
              <Search className="size-3.5 shrink-0 text-muted" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by hobby or topic…"
                className="w-full bg-transparent text-xs text-ink placeholder:text-muted focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {TOPIC_FILTERS.map((topic) => (
              <button
                key={topic.id}
                type="button"
                onClick={() => setTopicFilter(topic.id)}
                className={`shrink-0 cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  topicFilter === topic.id
                    ? 'border-primary bg-primary text-on-action'
                    : 'border-edge bg-surface text-muted hover:bg-wash hover:text-ink'
                }`}
              >
                {topic.label}
              </button>
            ))}
          </div>
        </div>

        {/* Editorial Community Feed */}
        {recordsLoading ? (
          <Card className="p-8 text-center text-sm text-muted">
            Loading community records…
          </Card>
        ) : filteredRecords.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="size-6" />}
            title={
              feedTab === 'following'
                ? 'No records from people you follow yet'
                : 'No matching community records yet'
            }
            description={
              feedTab === 'following'
                ? 'Follow creators from the Discover sidebar or Explore to see their public records here.'
                : 'Try clearing your topic filter or share the first record!'
            }
            action={
              <Button variant="outline" onClick={() => setTopicFilter('all')}>
                Show all hobbies
              </Button>
            }
          />
        ) : (
          <div className="space-y-7">
            {filteredRecords.map((r) => (
              <article
                key={r.id}
                className="overflow-hidden rounded-[18px] border border-edge bg-surface transition-colors"
              >
                {/* Author Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4 pb-3">
                  <div className="flex items-center gap-3">
                    {r.author && (
                      <Link to={`/profile/${r.author.username}`}>
                        <Avatar
                          src={r.author.avatar_url}
                          name={r.author.full_name}
                          size="md"
                        />
                      </Link>
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {r.author && (
                          <Link
                            to={`/profile/${r.author.username}`}
                            className="text-sm font-bold text-ink hover:underline"
                          >
                            {r.author.full_name}
                          </Link>
                        )}
                        {r.author && (
                          <span className="text-xs text-muted">@{r.author.username}</span>
                        )}
                      </div>
                      <p className="text-[11px] text-muted">
                        {new Date(r.activity_date || r.created_at).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {r.hobby_space_name && (
                      <Link to={`/my-hobbies/${r.hobby_space_id}`}>
                        <Badge>{r.hobby_space_name}</Badge>
                      </Link>
                    )}
                    {r.project_title && r.project_id && (
                      <Link
                        to={`/projects/${r.project_id}`}
                        className="inline-flex items-center gap-1 rounded-full border border-edge bg-wash px-2.5 py-0.5 text-[11px] font-bold text-muted hover:text-ink"
                      >
                        <FolderKanban className="size-3" /> {r.project_title}
                      </Link>
                    )}
                  </div>
                </div>

                {/* Image / Video Media (natural aspect ratio) */}
                {r.media.length > 0 && (
                  <Link to={`/records/${r.id}`} className="block bg-wash">
                    {r.media.length === 1 ? (
                      r.media[0].media_type === 'video' ? (
                        <video
                          src={r.media[0].url}
                          controls
                          className="max-h-[540px] w-full object-contain"
                        />
                      ) : (
                        <img
                          src={r.media[0].url}
                          alt={r.title || 'Hobby record'}
                          loading="lazy"
                          className="max-h-[540px] w-full object-cover"
                        />
                      )
                    ) : (
                      <div className="grid grid-cols-2 gap-1">
                        {r.media.slice(0, 4).map((m) =>
                          m.media_type === 'video' ? (
                            <video
                              key={m.id}
                              src={m.url}
                              className="h-64 w-full object-cover"
                            />
                          ) : (
                            <img
                              key={m.id}
                              src={m.url}
                              alt={r.title || 'Hobby record'}
                              loading="lazy"
                              className="h-64 w-full object-cover"
                            />
                          ),
                        )}
                      </div>
                    )}
                  </Link>
                )}

                {/* Record Title, Notes & Tags */}
                <div className="px-5 py-4">
                  <Link to={`/records/${r.id}`} className="block group">
                    {r.title && (
                      <h2 className="font-editorial text-xl font-medium tracking-[-0.02em] text-ink group-hover:text-accent">
                        {r.title}
                      </h2>
                    )}
                    {r.notes && (
                      <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-muted line-clamp-4">
                        {r.notes}
                      </p>
                    )}
                  </Link>

                  {r.tags.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {r.tags.map((tag) => (
                        <Link
                          key={tag}
                          to={`/explore?q=${encodeURIComponent(tag)}`}
                          className="rounded-full bg-wash px-2.5 py-0.5 text-[11px] font-semibold text-muted hover:text-ink"
                        >
                          #{tag}
                        </Link>
                      ))}
                    </div>
                  )}

                  {/* Subtle Interactions */}
                  <div className="mt-4 flex items-center justify-between border-t border-edge pt-3 text-xs font-bold text-muted">
                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={() => {
                          if (!user) {
                            navigate('/login');
                            return;
                          }
                          likeRecord.mutate(r);
                        }}
                        className={`inline-flex cursor-pointer items-center gap-1.5 transition-colors hover:text-secondary ${
                          r.liked_by_me ? 'text-secondary' : ''
                        }`}
                      >
                        <Heart className={`size-4 ${r.liked_by_me ? 'fill-current' : ''}`} />
                        <span>{r.like_count}</span>
                      </button>

                      <Link
                        to={`/records/${r.id}`}
                        className="inline-flex items-center gap-1.5 transition-colors hover:text-ink"
                      >
                        <MessageCircle className="size-4" />
                        <span>{r.comment_count}</span>
                      </Link>
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          if (!user) {
                            navigate('/login');
                            return;
                          }
                          saveRecord.mutate(r);
                        }}
                        className={`inline-flex cursor-pointer items-center gap-1 transition-colors hover:text-accent ${
                          r.saved_by_me ? 'text-accent' : ''
                        }`}
                        aria-label="Save record"
                      >
                        <Bookmark className={`size-4 ${r.saved_by_me ? 'fill-current' : ''}`} />
                        <span>{r.saved_by_me ? 'Saved' : 'Save'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleShare(r.id)}
                        className="inline-flex cursor-pointer items-center gap-1 transition-colors hover:text-ink"
                        aria-label="Share record"
                      >
                        {copiedId === r.id ? (
                          <>
                            <Check className="size-4 text-accent" />
                            <span className="text-accent">Copied</span>
                          </>
                        ) : (
                          <>
                            <Share2 className="size-4" />
                            <span>Share</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* Tablet / Mobile Discover Fallback (hidden on xl where rightSidebar shows) */}
        <section className="space-y-4 pt-4 xl:hidden">{discoverSidebar}</section>
      </div>

      <CreateRecordModal open={recordModalOpen} onClose={() => setRecordModalOpen(false)} />
      <CreateSpaceModal open={spaceModalOpen} onClose={() => setSpaceModalOpen(false)} />
    </AppShell>
  );
}
