import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, FolderKanban, Globe, Lock, PenLine, Plus } from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Tabs } from '../components/ui/Tabs';
import { EmptyState } from '../components/ui/EmptyState';
import { CreateSpaceModal } from '../components/domain/CreateSpaceModal';
import { CreateRecordModal } from '../components/domain/CreateRecordModal';
import { RecordCard } from '../components/domain/RecordCard';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import type { HobbyRecord, HobbySpace, Project } from '../types';

type WorkspaceTab = 'hobbies' | 'records' | 'projects' | 'saved' | 'feed';
type FeedSubTab = 'for-you' | 'following' | 'latest';

export function YouPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<WorkspaceTab>('hobbies');
  const [feedTab, setFeedTab] = useState<FeedSubTab>('for-you');
  const [spaceModalOpen, setSpaceModalOpen] = useState(false);
  const [recordModalOpen, setRecordModalOpen] = useState(false);

  const [myRecordsPage, setMyRecordsPage] = useState(1);
  const [myRecords, setMyRecords] = useState<HobbyRecord[]>([]);

  const { data: spaces = [], isLoading: spacesLoading } = useQuery<HobbySpace[]>({
    queryKey: ['my-spaces'],
    queryFn: async () => (await api.get('/spaces')).data.data,
  });

  const { data: myRecordsRes, isLoading: myRecordsLoading, isFetching: myRecordsFetching } = useQuery({
    queryKey: ['records', 'mine', myRecordsPage],
    queryFn: async () =>
      (await api.get(`/records?scope=mine&per_page=12&page=${myRecordsPage}`)).data,
    enabled: tab === 'records',
  });

  useEffect(() => {
    if (!myRecordsRes) return;
    const incoming: HobbyRecord[] = myRecordsRes.data ?? [];
    if (myRecordsPage === 1) {
      setMyRecords(incoming);
    } else {
      setMyRecords((prev) => {
        const seen = new Set(prev.map((r) => r.id));
        return [...prev, ...incoming.filter((r) => !seen.has(r.id))];
      });
    }
  }, [myRecordsRes, myRecordsPage]);

  const { data: projects = [], isLoading: projectsLoading } = useQuery<Project[]>({
    queryKey: ['projects', 'mine'],
    queryFn: async () => (await api.get('/projects?scope=mine')).data.data,
    enabled: tab === 'projects',
  });

  const { data: savedRecords = [], isLoading: savedLoading } = useQuery<HobbyRecord[]>({
    queryKey: ['saved', 'records'],
    queryFn: async () => (await api.get('/saved?tab=records')).data.data,
    enabled: tab === 'saved',
  });

  const feedScope = feedTab === 'following' ? 'following' : 'public';
  const { data: feedRes, isLoading: feedLoading } = useQuery({
    queryKey: ['records', 'you-feed', feedScope, feedTab],
    queryFn: async () =>
      (await api.get(`/records?scope=${feedScope}&per_page=18`)).data,
    enabled: tab === 'feed',
  });

  const feedRecords: HobbyRecord[] = feedRes?.data ?? [];
  const hasNextMyRecords = Boolean(myRecordsRes?.meta?.has_next);

  return (
    <AppShell>
      <div className="space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-edge pb-6">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">
              Personal workspace
            </p>
            <h1 className="mt-1 font-editorial text-4xl font-medium tracking-[-0.035em] text-ink sm:text-5xl">
              You<span className="text-accent">.</span>
            </h1>
            <p className="mt-2 max-w-xl text-sm text-muted">
              Your private and public hobby journals, records, projects, and personalized feed.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" onClick={() => setSpaceModalOpen(true)}>
              <Plus className="size-4" /> New hobby space
            </Button>
          </div>
        </header>

        {/* Prominent Substack-inspired Posting Prompt */}
        <button
          type="button"
          onClick={() => (spaces.length > 0 ? setRecordModalOpen(true) : setSpaceModalOpen(true))}
          className="flex w-full cursor-pointer items-center justify-between gap-4 rounded-xl border border-edge bg-paper px-5 py-4 text-left transition-colors hover:bg-wash/50"
        >
          <div className="flex items-center gap-3.5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-wash text-ink">
              <PenLine className="size-4" />
            </span>
            <div>
              <p className="font-editorial text-xl font-medium text-ink">
                What have you been doing today?
              </p>
              <p className="text-xs text-muted">
                {spaces.length > 0
                  ? 'Add a photo, quick note, or practice session — private by default.'
                  : 'Create your first Hobby Space to start documenting.'}
              </p>
            </div>
          </div>
          <span className="hidden rounded-lg bg-action px-3.5 py-2 text-xs font-bold text-on-action sm:inline-block">
            {spaces.length > 0 ? 'Write entry' : 'Start a hobby'}
          </span>
        </button>

        <Tabs
          tabs={[
            { id: 'hobbies', label: 'My Hobbies', count: spaces.length },
            { id: 'records', label: 'My Records' },
            { id: 'projects', label: 'My Projects' },
            { id: 'saved', label: 'Saved' },
            { id: 'feed', label: 'Personalized Feed' },
          ]}
          active={tab}
          onChange={(id) => setTab(id as WorkspaceTab)}
        />

        {/* My Hobbies */}
        {tab === 'hobbies' && (
          <section className="space-y-6">
            {spacesLoading ? (
              <p className="py-8 text-sm text-muted">Loading your hobby spaces…</p>
            ) : spaces.length === 0 ? (
              <EmptyState
                icon={<BookOpen className="size-6" />}
                title="Start your first Hobby Space"
                description="Create a private or public journal for any interest—watercolour, baking, guitar, coding, or anything else."
                action={
                  <Button variant="primary" onClick={() => setSpaceModalOpen(true)}>
                    <Plus className="size-4" /> New hobby space
                  </Button>
                }
              />
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {spaces.map((space) => (
                  <Link
                    key={space.id}
                    to={`/my-hobbies/${space.id}`}
                    className="group flex flex-col overflow-hidden rounded-xl border border-edge bg-paper transition-colors hover:bg-wash/40"
                  >
                    <div className="h-32 overflow-hidden bg-wash">
                      {space.cover_url ? (
                        <img
                          src={space.cover_url}
                          alt={space.name}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center font-editorial text-3xl text-muted">
                          {space.name[0]}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex items-center justify-between gap-2">
                        <Badge>
                          {space.visibility === 'private' ? (
                            <>
                              <Lock className="size-3" /> Private
                            </>
                          ) : space.visibility === 'followers' ? (
                            <>
                              <Globe className="size-3" /> Followers
                            </>
                          ) : (
                            <>
                              <Globe className="size-3" /> Public
                            </>
                          )}
                        </Badge>
                        <span className="text-xs font-medium text-muted">
                          {space.record_count} {space.record_count === 1 ? 'record' : 'records'}
                        </span>
                      </div>
                      <h2 className="mt-3 font-editorial text-2xl font-medium text-ink group-hover:text-accent">
                        {space.name}
                      </h2>
                      <p className="mt-1 flex-1 text-sm text-muted line-clamp-2">
                        {space.description || 'Personal archive for this hobby.'}
                      </p>
                      <div className="mt-4 flex items-center justify-between border-t border-edge pt-3 text-xs font-medium text-muted">
                        <span>{space.project_count} projects</span>
                        <span className="text-ink">Open journal →</span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}

            {user && (
              <div className="border-t border-edge pt-4 text-xs text-muted">
                Looking for your overall contribution graph?{' '}
                <Link to={`/profile/${user.username}`} className="font-semibold text-ink underline underline-offset-4">
                  View your Profile
                </Link>
                .
              </div>
            )}
          </section>
        )}

        {/* My Records */}
        {tab === 'records' && (
          <section className="space-y-4">
            {myRecordsLoading && myRecords.length === 0 ? (
              <p className="py-8 text-sm text-muted">Loading your records…</p>
            ) : myRecords.length === 0 ? (
              <EmptyState
                title="No records yet"
                description="Document a practice session, an experiment, or a finished piece."
                action={
                  spaces.length > 0 ? (
                    <Button variant="primary" onClick={() => setRecordModalOpen(true)}>
                      <Plus className="size-4" /> Add first record
                    </Button>
                  ) : (
                    <Button variant="primary" onClick={() => setSpaceModalOpen(true)}>
                      <Plus className="size-4" /> New hobby space
                    </Button>
                  )
                }
              />
            ) : (
              <>
                <div className="space-y-4">
                  {myRecords.map((r) => (
                    <RecordCard key={r.id} record={r} showAuthor={false} />
                  ))}
                </div>
                {hasNextMyRecords && (
                  <div className="flex justify-center pt-2">
                    <Button
                      variant="outline"
                      disabled={myRecordsFetching}
                      onClick={() => setMyRecordsPage((p) => p + 1)}
                    >
                      {myRecordsFetching ? 'Loading…' : 'Load older records'}
                    </Button>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* My Projects */}
        {tab === 'projects' && (
          <section>
            {projectsLoading ? (
              <p className="py-8 text-sm text-muted">Loading your projects…</p>
            ) : projects.length === 0 ? (
              <EmptyState
                icon={<FolderKanban className="size-6" />}
                title="No projects yet"
                description="Projects are optional collections of related records inside any Hobby Space."
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {projects.map((p) => (
                  <Link
                    key={p.id}
                    to={`/projects/${p.id}`}
                    className="rounded-xl border border-edge bg-paper p-5 transition-colors hover:bg-wash/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge>{p.hobby_space_name}</Badge>
                      <Badge>{p.status}</Badge>
                    </div>
                    <h2 className="mt-3 font-editorial text-xl font-medium text-ink">
                      {p.title}
                    </h2>
                    {p.description && (
                      <p className="mt-1 text-sm text-muted line-clamp-2">{p.description}</p>
                    )}
                    <p className="mt-3 text-xs font-medium text-muted">
                      {p.record_count} {p.record_count === 1 ? 'record' : 'records'} · {p.visibility}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Saved */}
        {tab === 'saved' && (
          <section>
            {savedLoading ? (
              <p className="py-8 text-sm text-muted">Loading saved records…</p>
            ) : savedRecords.length === 0 ? (
              <EmptyState
                title="Nothing saved yet"
                description="Bookmark entries from Discover or Search to revisit them here."
              />
            ) : (
              <div className="space-y-4">
                {savedRecords.map((r) => (
                  <RecordCard key={r.id} record={r} />
                ))}
              </div>
            )}
          </section>
        )}

        {/* Personalized Feed (For You / Following / Latest) */}
        {tab === 'feed' && (
          <section className="space-y-5">
            <div className="flex flex-wrap items-center gap-2 border-b border-edge pb-3">
              {(
                [
                  { id: 'for-you', label: 'For You' },
                  { id: 'following', label: 'Following' },
                  { id: 'latest', label: 'Latest' },
                ] as { id: FeedSubTab; label: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFeedTab(item.id)}
                  className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                    feedTab === item.id
                      ? 'bg-plum text-blossom'
                      : 'text-muted hover:bg-wash hover:text-ink'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {feedLoading ? (
              <p className="py-8 text-sm text-muted">Loading your feed…</p>
            ) : feedRecords.length === 0 ? (
              <EmptyState
                title={feedTab === 'following' ? 'No following activity yet' : 'No feed entries yet'}
                description={
                  feedTab === 'following'
                    ? 'Follow makers on Discover or Search to see their public and followers-only updates here.'
                    : 'Explore Discover to see what the community is making.'
                }
              />
            ) : (
              <div className="space-y-4">
                {feedRecords.map((r) => (
                  <RecordCard key={r.id} record={r} />
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      <CreateSpaceModal open={spaceModalOpen} onClose={() => setSpaceModalOpen(false)} />
      <CreateRecordModal open={recordModalOpen} onClose={() => setRecordModalOpen(false)} />
    </AppShell>
  );
}
