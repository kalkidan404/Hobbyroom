import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { Card } from '../components/ui/Card';
import { Avatar } from '../components/ui/Avatar';
import { Button } from '../components/ui/Button';
import { Tabs } from '../components/ui/Tabs';
import { EmptyState } from '../components/ui/EmptyState';
import { api } from '../services/api';
import { formatRelativeTime } from '../utils/date';
import type { NotificationItem } from '../types';

export function NotificationsPage() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const { data } = useQuery<{ items: NotificationItem[]; unread_count: number }>({
    queryKey: ['notifications', filter],
    queryFn: async () => (await api.get(`/notifications?filter=${filter}`)).data.data,
  });

  const markRead = useMutation({
    mutationFn: async (id: number) => api.post(`/notifications/${id}/read`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-count'] });
    },
  });

  const markAllRead = useMutation({
    mutationFn: async () => api.post('/notifications/read-all'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-count'] });
    },
  });

  const items = data?.items ?? [];

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[12px] font-bold uppercase tracking-[0.15em] text-muted">
              Stay in the loop
            </p>
            <h1 className="mt-1 font-editorial text-4xl font-medium tracking-[-0.035em] text-ink sm:text-5xl">
              Notifications
            </h1>
          </div>
          <Button variant="outline" size="sm" onClick={() => markAllRead.mutate()}>
            Mark all as read
          </Button>
        </div>

        <Tabs
          tabs={[
            { id: 'all', label: 'All' },
            { id: 'unread', label: 'Unread', count: data?.unread_count },
          ]}
          active={filter}
          onChange={(id) => setFilter(id as 'all' | 'unread')}
        />

        {items.length === 0 ? (
          <EmptyState
            icon={<Bell className="size-6" />}
            title="You're all caught up"
            description="Notifications for likes, comments, followers, and messages appear here."
          />
        ) : (
          <Card className="divide-y divide-edge">
            {items.map((n) => (
              <div
                key={n.id}
                className={`flex items-center justify-between gap-4 p-4 ${
                  n.is_read ? '' : 'bg-wash/60'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Avatar
                    src={n.actor?.avatar_url}
                    name={n.actor?.full_name || 'Hobbyroom'}
                    size="sm"
                  />
                  <div>
                    <p className="text-sm font-medium text-ink">{n.summary}</p>
                    <p className="text-xs text-muted">{formatRelativeTime(n.created_at)}</p>
                  </div>
                </div>
                {!n.is_read && (
                  <Button variant="clear" size="sm" onClick={() => markRead.mutate(n.id)}>
                    Mark as read
                  </Button>
                )}
              </div>
            ))}
          </Card>
        )}
      </div>
    </AppShell>
  );
}
