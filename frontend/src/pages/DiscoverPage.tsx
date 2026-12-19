import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { Card } from '../components/ui/Card';
import { Avatar } from '../components/ui/Avatar';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Input, Select } from '../components/ui/Input';
import { Tabs } from '../components/ui/Tabs';
import { EmptyState } from '../components/ui/EmptyState';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import type { Hobby, UserSummary } from '../types';

interface DiscoverUser extends UserSummary {
  hobbies: { id: number; name: string; slug: string }[];
  shared_hobbies_count: number;
  is_following: boolean;
  follower_count: number;
}

export function DiscoverPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState('suggested');
  const [q, setQ] = useState(searchParams.get('q') || '');
  const [hobby, setHobby] = useState('');

  const { data: hobbies = [] } = useQuery<Hobby[]>({
    queryKey: ['hobbies'],
    queryFn: async () => (await api.get('/hobbies')).data.data,
  });

  const { data: users = [], isLoading } = useQuery<DiscoverUser[]>({
    queryKey: ['discover-users', tab, q, hobby],
    queryFn: async () => {
      const params = new URLSearchParams({ tab });
      if (q) params.set('q', q);
      if (hobby) params.set('hobby', hobby);
      return (await api.get(`/users?${params.toString()}`)).data.data;
    },
  });

  const followMutation = useMutation({
    mutationFn: async ({ username, is_following }: { username: string; is_following: boolean }) => {
      if (is_following) {
        await api.delete(`/users/${username}/follow`);
      } else {
        await api.post(`/users/${username}/follow`);
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['discover-users'] }),
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-[0.15em] text-muted">
            People discovery
          </p>
          <h1 className="mt-1 font-editorial text-4xl font-medium tracking-[-0.035em] text-ink sm:text-5xl">
            Find your people
          </h1>
        </div>

        <Tabs
          tabs={[
            { id: 'suggested', label: 'Suggested' },
            { id: 'communities', label: 'Joined communities' },
            { id: 'active', label: 'Recently active' },
          ]}
          active={tab}
          onChange={setTab}
        />

        <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search makers by name, @username, or bio…"
          />
          <Select value={hobby} onChange={(e) => setHobby(e.target.value)}>
            <option value="">All hobbies</option>
            {hobbies.map((h) => (
              <option key={h.id} value={h.slug}>
                {h.name}
              </option>
            ))}
          </Select>
        </div>

        {isLoading ? (
          <p className="text-sm text-muted">Finding makers…</p>
        ) : users.length === 0 ? (
          <EmptyState
            icon={<Users className="size-6" />}
            title="No makers matched"
            description="Try a different search term or clear the hobby filter."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {users.map((u) => (
              <Card key={u.id} className="flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <Link to={`/profile/${u.username}`} className="flex items-center gap-3 min-w-0">
                    <Avatar src={u.avatar_url} name={u.full_name} />
                    <div className="min-w-0">
                      <p className="truncate font-bold text-ink hover:underline">{u.full_name}</p>
                      <p className="truncate text-xs text-muted">@{u.username}</p>
                    </div>
                  </Link>
                  {user && (
                    <Button
                      size="sm"
                      variant={u.is_following ? 'soft' : 'outline'}
                      onClick={() =>
                        followMutation.mutate({ username: u.username, is_following: u.is_following })
                      }
                    >
                      {u.is_following ? 'Following' : 'Follow'}
                    </Button>
                  )}
                </div>

                <p className="mt-3 flex-1 text-sm leading-relaxed text-muted">
                  {u.bio || 'Exploring hobbies on Hobbyroom.'}
                </p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {u.hobbies.slice(0, 3).map((h) => (
                    <Badge key={h.id}>{h.name}</Badge>
                  ))}
                  {u.shared_hobbies_count > 0 && (
                    <span className="text-[11px] font-bold text-muted">
                      · {u.shared_hobbies_count} shared
                    </span>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
