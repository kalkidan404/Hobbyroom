import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Tabs } from '../components/ui/Tabs';
import { Avatar } from '../components/ui/Avatar';
import { PostCard } from '../components/domain/PostCard';
import { CreatePostModal } from '../components/domain/CreatePostModal';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import type { Challenge, Community, Post, ResourceItem, UserSummary } from '../types';

export function CommunityDetailPage() {
  const { community: slug } = useParams();
  const { user, refreshUser } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('feed');
  const [createOpen, setCreateOpen] = useState(false);

  const { data: comm, isLoading } = useQuery<Community>({
    queryKey: ['community', slug],
    queryFn: async () => (await api.get(`/communities/${slug}`)).data.data,
  });

  const { data: posts = [] } = useQuery<Post[]>({
    queryKey: ['posts', 'community', slug, tab],
    queryFn: async () => {
      const typeParam = tab === 'discussions' ? '&post_type=discussion' : '';
      return (await api.get(`/posts?community=${slug}${typeParam}`)).data.data;
    },
    enabled: tab === 'feed' || tab === 'discussions',
  });

  const { data: members = [] } = useQuery<UserSummary[]>({
    queryKey: ['community-members', slug],
    queryFn: async () => (await api.get(`/communities/${slug}/members`)).data.data,
    enabled: tab === 'members',
  });

  const { data: resources = [] } = useQuery<ResourceItem[]>({
    queryKey: ['community-resources', slug],
    queryFn: async () => (await api.get(`/resources?community=${slug}`)).data.data,
    enabled: tab === 'resources',
  });

  const { data: challenges = [] } = useQuery<Challenge[]>({
    queryKey: ['community-challenges', slug],
    queryFn: async () => (await api.get(`/challenges?community=${slug}`)).data.data,
    enabled: tab === 'challenges',
  });

  const joinMutation = useMutation({
    mutationFn: async () => {
      if (comm?.is_member) {
        await api.delete(`/communities/${slug}/join`);
      } else {
        await api.post(`/communities/${slug}/join`);
      }
    },
    onSuccess: async () => {
      await refreshUser();
      queryClient.invalidateQueries({ queryKey: ['community', slug] });
    },
  });

  if (isLoading || !comm) {
    return (
      <AppShell>
        <Card className="p-8 text-center text-sm text-muted">Loading community…</Card>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <Card>
          <div className="h-48 overflow-hidden bg-wash sm:h-60">
            {comm.cover_url && (
              <img src={comm.cover_url} alt={comm.name} className="h-full w-full object-cover" />
            )}
          </div>
          <div className="p-5 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                {comm.category_name && <Badge>{comm.category_name}</Badge>}
                <h1 className="mt-2 font-editorial text-4xl font-medium tracking-[-0.035em] text-ink">
                  {comm.name}
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
                  {comm.description}
                </p>
                <p className="mt-2 text-xs font-bold text-ink">{comm.member_count} members</p>
              </div>
              {user && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant={comm.is_member ? 'soft' : 'outline'}
                    onClick={() => joinMutation.mutate()}
                  >
                    {comm.is_member ? 'Joined' : 'Join community'}
                  </Button>
                  <Button variant="primary" onClick={() => setCreateOpen(true)}>
                    <Plus className="size-4" /> New post
                  </Button>
                </div>
              )}
            </div>
          </div>
        </Card>

        <Tabs
          tabs={[
            { id: 'feed', label: 'Feed' },
            { id: 'discussions', label: 'Discussions' },
            { id: 'members', label: 'Members' },
            { id: 'resources', label: 'Resources' },
            { id: 'challenges', label: 'Challenges' },
            { id: 'about', label: 'About' },
          ]}
          active={tab}
          onChange={setTab}
        />

        {(tab === 'feed' || tab === 'discussions') && (
          <div className="space-y-4">
            {posts.length === 0 ? (
              <Card className="p-8 text-center text-sm text-muted">
                No {tab === 'discussions' ? 'discussions' : 'posts'} in this community yet.
              </Card>
            ) : (
              posts.map((p) => <PostCard key={p.id} post={p} />)
            )}
          </div>
        )}

        {tab === 'members' && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {members.map((m) => (
              <Card key={m.id} className="flex items-center gap-3 p-4">
                <Avatar src={m.avatar_url} name={m.full_name} />
                <div className="min-w-0">
                  <Link
                    to={`/profile/${m.username}`}
                    className="block truncate font-bold text-ink hover:underline"
                  >
                    {m.full_name}
                  </Link>
                  <p className="truncate text-xs text-muted">@{m.username}</p>
                </div>
              </Card>
            ))}
          </div>
        )}

        {tab === 'resources' && (
          <div className="grid gap-4 sm:grid-cols-2">
            {resources.map((r) => (
              <Card key={r.id} className="p-5">
                <Badge>{r.resource_type}</Badge>
                <h3 className="mt-2 font-editorial text-xl font-medium text-ink">{r.title}</h3>
                <p className="mt-1 text-sm text-muted">{r.description}</p>
                <a
                  href={r.external_url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-block text-xs font-bold text-ink hover:underline"
                >
                  Open resource →
                </a>
              </Card>
            ))}
          </div>
        )}

        {tab === 'challenges' && (
          <div className="grid gap-4 sm:grid-cols-2">
            {challenges.map((c) => (
              <Card key={c.id} className="p-5">
                <h3 className="font-editorial text-2xl font-medium text-ink">{c.title}</h3>
                <p className="mt-1 text-sm text-muted">{c.description}</p>
                <Link to={`/challenges/${c.slug}`} className="mt-3 inline-block">
                  <Button variant="soft" size="sm">
                    View challenge
                  </Button>
                </Link>
              </Card>
            ))}
          </div>
        )}

        {tab === 'about' && (
          <Card className="p-6">
            <h2 className="font-editorial text-2xl font-medium text-ink">Community Guidelines</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {comm.rules || 'Be welcoming, share works-in-progress kindly, and credit references.'}
            </p>
          </Card>
        )}
      </div>

      <CreatePostModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        defaultCommunityId={comm.id}
        defaultHobbyId={comm.hobby_id}
      />
    </AppShell>
  );
}
