import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Lock, Globe, Plus } from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Tabs } from '../components/ui/Tabs';
import { Avatar } from '../components/ui/Avatar';
import { PostCard } from '../components/domain/PostCard';
import { RecordCard } from '../components/domain/RecordCard';
import { CreateRecordModal } from '../components/domain/CreateRecordModal';
import { CreateSpaceModal } from '../components/domain/CreateSpaceModal';
import { EmptyState } from '../components/ui/EmptyState';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import type { Challenge, HobbyRecord, HobbySpace, Post, UserSummary } from '../types';

export function HomePage() {
  const { user } = useAuth();
  const [feedTab, setFeedTab] = useState<'records' | 'following' | 'communities'>('records');
  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [spaceModalOpen, setSpaceModalOpen] = useState(false);

  const { data: mySpaces = [] } = useQuery<HobbySpace[]>({
    queryKey: ['my-spaces'],
    queryFn: async () => (await api.get('/spaces')).data.data,
  });

  const { data: publicRecordsRes, isLoading: recordsLoading } = useQuery({
    queryKey: ['records', feedTab === 'following' ? 'following' : 'public'],
    queryFn: async () =>
      (
        await api.get(
          `/records?scope=${feedTab === 'following' ? 'following' : 'public'}&per_page=10`,
        )
      ).data,
    enabled: feedTab === 'records' || feedTab === 'following',
  });

  const { data: communityPostsRes, isLoading: postsLoading } = useQuery({
    queryKey: ['posts', 'communities'],
    queryFn: async () => (await api.get('/posts?feed=communities&per_page=10')).data,
    enabled: feedTab === 'communities',
  });

  const { data: challenges = [] } = useQuery<Challenge[]>({
    queryKey: ['challenges-featured'],
    queryFn: async () => (await api.get('/challenges?tab=featured')).data.data,
  });

  const { data: suggestedUsers = [] } = useQuery<(UserSummary & { is_following?: boolean })[]>({
    queryKey: ['suggested-users-home'],
    queryFn: async () => (await api.get('/users?tab=suggested&per_page=3')).data.data,
  });

  const records: HobbyRecord[] = publicRecordsRes?.data ?? [];
  const communityPosts: Post[] = communityPostsRes?.data ?? [];
  const featuredChallenge = challenges[0];

  const rightSidebar = (
    <>
      <Card className="p-4">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-muted">
            Creators to follow
          </p>
          <Link to="/discover" className="text-xs font-bold text-ink hover:underline">
            See all
          </Link>
        </div>
        <div className="mt-3 space-y-3">
          {suggestedUsers.slice(0, 3).map((u) => (
            <Link
              key={u.id}
              to={`/profile/${u.username}`}
              className="flex items-center gap-2.5 rounded-lg p-1 hover:bg-wash"
            >
              <Avatar src={u.avatar_url} name={u.full_name} size="sm" />
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-ink">{u.full_name}</p>
                <p className="truncate text-[11px] text-muted">@{u.username}</p>
              </div>
            </Link>
          ))}
        </div>
      </Card>

      {featuredChallenge && (
        <Card className="p-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-muted">
            Community challenge
          </p>
          <Link to={`/challenges/${featuredChallenge.slug}`} className="mt-2 block">
            <h3 className="font-editorial text-xl font-medium text-ink hover:underline">
              {featuredChallenge.title}
            </h3>
          </Link>
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted">
            {featuredChallenge.description}
          </p>
          <Link to={`/challenges/${featuredChallenge.slug}`} className="mt-3 block">
            <Button variant="soft" size="sm" className="w-full">
              View challenge
            </Button>
          </Link>
        </Card>
      )}
    </>
  );

  return (
    <AppShell rightSidebar={rightSidebar}>
      <div className="space-y-6">
        {/* Personal Welcome Banner */}
        <div className="rounded-[19px] bg-plum p-6 text-blossom sm:p-8">
          <p className="text-[12px] font-bold uppercase tracking-[0.15em] text-decant">
            Your creative corner
          </p>
          <h1 className="mt-2 font-editorial text-3xl font-medium leading-[1.04] tracking-[-0.035em] sm:text-[42px]">
            Good to see you, {user?.full_name.split(' ')[0]}.
          </h1>
          <p className="mt-2 max-w-xl text-sm text-blossom/85">
            Document a session in your private Hobby Spaces, or browse public records from fellow
            makers.
          </p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            {mySpaces.length > 0 && (
              <Button variant="soft" size="sm" onClick={() => setRecordModalOpen(true)}>
                <Plus className="size-4" /> Add a record
              </Button>
            )}
            <Link to="/my-hobbies">
              <Button
                variant="outline"
                size="sm"
                className="border-decant/60 text-blossom hover:bg-night/30"
              >
                Open My Hobbies
              </Button>
            </Link>
          </div>
        </div>

        {/* Personal Hobby Spaces Strip */}
        <div>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[12px] font-bold uppercase tracking-[0.15em] text-muted">
              Your Hobby Spaces
            </p>
            <button
              type="button"
              onClick={() => setSpaceModalOpen(true)}
              className="cursor-pointer text-xs font-bold text-ink hover:underline"
            >
              + New Hobby Space
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {mySpaces.slice(0, 3).map((space) => (
              <Link key={space.id} to={`/my-hobbies/${space.id}`}>
                <Card className="p-4 transition-colors hover:bg-wash/60">
                  <div className="flex items-center justify-between">
                    <Badge>
                      {space.visibility === 'private' ? (
                        <>
                          <Lock className="size-3" /> Private
                        </>
                      ) : (
                        <>
                          <Globe className="size-3" /> Public
                        </>
                      )}
                    </Badge>
                    <span className="text-xs font-bold text-muted">
                      {space.record_count} records
                    </span>
                  </div>
                  <h3 className="mt-2 font-editorial text-xl font-medium text-ink">
                    {space.name}
                  </h3>
                </Card>
              </Link>
            ))}
          </div>
        </div>

        {/* Social & Discovery Feed */}
        <Tabs
          tabs={[
            { id: 'records', label: 'Public Records' },
            { id: 'following', label: 'Following' },
            { id: 'communities', label: 'Community Activity' },
          ]}
          active={feedTab}
          onChange={(id) => setFeedTab(id as 'records' | 'following' | 'communities')}
        />

        {feedTab === 'communities' ? (
          postsLoading ? (
            <Card className="p-8 text-center text-sm text-muted">Loading community posts…</Card>
          ) : communityPosts.length === 0 ? (
            <EmptyState
              title="No community posts yet"
              description="Join communities in Explore to see shared discussions here."
              action={
                <Link to="/explore">
                  <Button variant="primary">Explore communities</Button>
                </Link>
              }
            />
          ) : (
            <div className="space-y-4">
              {communityPosts.map((p) => (
                <PostCard key={p.id} post={p} />
              ))}
            </div>
          )
        ) : recordsLoading ? (
          <Card className="p-8 text-center text-sm text-muted">Loading records…</Card>
        ) : records.length === 0 ? (
          <EmptyState
            title="No public records here yet"
            description="Follow creators or explore public Hobby Spaces to discover what others are making."
            action={
              <Link to="/explore">
                <Button variant="primary">Explore Hobbyroom</Button>
              </Link>
            }
          />
        ) : (
          <div className="space-y-4">
            {records.map((r) => (
              <RecordCard key={r.id} record={r} />
            ))}
          </div>
        )}
      </div>

      <CreateRecordModal open={recordModalOpen} onClose={() => setRecordModalOpen(false)} />
      <CreateSpaceModal open={spaceModalOpen} onClose={() => setSpaceModalOpen(false)} />
    </AppShell>
  );
}
