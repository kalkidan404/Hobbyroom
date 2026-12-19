import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Mail, MapPin } from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { Card } from '../components/ui/Card';
import { Avatar } from '../components/ui/Avatar';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Tabs } from '../components/ui/Tabs';
import { ProgressBar } from '../components/ui/ProgressBar';
import { PostCard } from '../components/domain/PostCard';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatJoinedDate } from '../utils/date';
import type {
  Community,
  Hobby,
  HobbySpace,
  LearningJourney,
  Post,
  UserSummary,
} from '../types';

interface ProfileData extends UserSummary {
  is_own: boolean;
  is_following: boolean;
  follower_count: number;
  following_count: number;
  post_count: number;
  hobbies: Hobby[];
  communities: Community[];
  spaces: HobbySpace[];
  journeys: LearningJourney[];
}

export function ProfilePage() {
  const { username } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('overview');

  const { data: profile, isLoading, isError } = useQuery<ProfileData>({
    queryKey: ['profile', username],
    queryFn: async () => (await api.get(`/users/${username}`)).data.data,
  });

  const { data: posts = [] } = useQuery<Post[]>({
    queryKey: ['posts', 'user', username],
    queryFn: async () => (await api.get(`/posts?username=${username}`)).data.data,
  });

  const followMutation = useMutation({
    mutationFn: async () => {
      if (profile?.is_following) {
        await api.delete(`/users/${username}/follow`);
      } else {
        await api.post(`/users/${username}/follow`);
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['profile', username] }),
  });

  const startMessageMutation = useMutation({
    mutationFn: async () =>
      (await api.post('/inbox/conversations', { recipient_username: username })).data.data,
    onSuccess: (conv) => navigate(`/inbox/${conv.id}`),
  });

  if (isLoading) {
    return (
      <AppShell>
        <Card className="p-8 text-center text-sm text-muted">Loading profile…</Card>
      </AppShell>
    );
  }

  if (isError || !profile) {
    return (
      <AppShell>
        <Card className="p-8 text-center text-sm text-muted">
          This profile is private or unavailable.
        </Card>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <Card>
          <div className="h-44 overflow-hidden bg-plum/20">
            {profile.cover_url && (
              <img
                src={profile.cover_url}
                alt="Cover"
                className="h-full w-full object-cover"
              />
            )}
          </div>
          <div className="relative px-6 pb-6 pt-12">
            <div className="absolute -top-10 left-6 rounded-full border-4 border-paper">
              <Avatar src={profile.avatar_url} name={profile.full_name} size="xl" />
            </div>

            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-[12px] font-bold uppercase tracking-[0.15em] text-muted">
                  @{profile.username} · Joined {formatJoinedDate(profile.created_at)}
                </p>
                <h1 className="mt-1 font-editorial text-4xl font-medium tracking-[-0.035em] text-ink">
                  {profile.full_name}
                </h1>
                <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted">
                  {profile.bio}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-4 text-xs font-bold text-muted">
                  {profile.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="size-3.5" /> {profile.location}
                    </span>
                  )}
                  <span>{profile.follower_count} followers</span>
                  <span>{profile.following_count} following</span>
                  <span>{profile.post_count} posts</span>
                </div>
              </div>

              {user && (
                <div className="flex flex-wrap gap-2">
                  {profile.is_own ? (
                    <Link to="/settings/profile">
                      <Button variant="outline">Edit profile</Button>
                    </Link>
                  ) : (
                    <>
                      <Button
                        variant={profile.is_following ? 'soft' : 'primary'}
                        onClick={() => followMutation.mutate()}
                      >
                        {profile.is_following ? 'Following' : 'Follow'}
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => startMessageMutation.mutate()}
                      >
                        <Mail className="size-4" /> Message
                      </Button>
                    </>
                  )}
                </div>
              )}
            </div>

            {profile.hobbies.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {profile.hobbies.map((h) => (
                  <Link key={h.id} to={`/hobbies/${h.slug}`}>
                    <Badge>{h.name}</Badge>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </Card>

        <Tabs
          tabs={[
            { id: 'overview', label: 'Overview' },
            { id: 'spaces', label: 'Hobby Spaces', count: profile.spaces?.length || 0 },
            { id: 'posts', label: 'Posts', count: posts.length },
            { id: 'journeys', label: 'Learning Journeys', count: profile.journeys.length },
            { id: 'achievements', label: 'Achievements' },
          ]}
          active={tab}
          onChange={setTab}
        />

        {tab === 'spaces' && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(profile.spaces || []).length === 0 ? (
              <Card className="p-6 text-sm text-muted sm:col-span-2 lg:col-span-3">
                No public Hobby Spaces shared.
              </Card>
            ) : (
              profile.spaces.map((s) => (
                <Card key={s.id} className="p-5">
                  <div className="flex items-center justify-between">
                    <Badge>{s.visibility}</Badge>
                    <span className="text-xs font-bold text-muted">{s.record_count} records</span>
                  </div>
                  <Link to={`/my-hobbies/${s.id}`} className="mt-2 block">
                    <h3 className="font-editorial text-2xl font-medium text-ink hover:underline">
                      {s.name}
                    </h3>
                  </Link>
                  <p className="mt-1 text-sm text-muted">{s.description}</p>
                </Card>
              ))
            )}
          </div>
        )}

        {(tab === 'overview' || tab === 'posts') && (
          <div className="space-y-4">
            <h2 className="font-editorial text-2xl font-medium text-ink">Recent posts</h2>
            {posts.length === 0 ? (
              <Card className="p-6 text-sm text-muted">No posts shared yet.</Card>
            ) : (
              posts.map((p) => <PostCard key={p.id} post={p} />)
            )}
          </div>
        )}

        {tab === 'hobbies' && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {profile.hobbies.map((h) => (
              <Card key={h.id} className="p-5">
                <Badge>{h.category_name}</Badge>
                <h3 className="mt-2 font-editorial text-2xl font-medium text-ink">{h.name}</h3>
                <p className="mt-1 text-sm text-muted">{h.description}</p>
              </Card>
            ))}
          </div>
        )}

        {tab === 'journeys' && (
          <div className="grid gap-4 sm:grid-cols-2">
            {profile.journeys.map((j) => (
              <Card key={j.id} className="p-5">
                <div className="flex items-center justify-between">
                  {j.hobby_name && <Badge>{j.hobby_name}</Badge>}
                  <span className="text-xs font-bold">{j.progress_percent}%</span>
                </div>
                <Link to={`/learning/${j.id}`} className="mt-2 block">
                  <h3 className="font-editorial text-2xl font-medium text-ink hover:underline">
                    {j.title}
                  </h3>
                </Link>
                <div className="mt-3">
                  <ProgressBar value={j.progress_percent} />
                </div>
              </Card>
            ))}
          </div>
        )}

        {tab === 'achievements' && (
          <div className="grid gap-4 sm:grid-cols-3">
            <Card className="p-5">
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">
                Communities
              </p>
              <p className="mt-2 font-editorial text-3xl font-medium text-ink">
                {profile.communities.length} joined
              </p>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">
                Journeys
              </p>
              <p className="mt-2 font-editorial text-3xl font-medium text-ink">
                {profile.journeys.length} tracked
              </p>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">
                Posts shared
              </p>
              <p className="mt-2 font-editorial text-3xl font-medium text-ink">
                {profile.post_count}
              </p>
            </Card>
          </div>
        )}
      </div>
    </AppShell>
  );
}
