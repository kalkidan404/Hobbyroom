import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bookmark } from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Tabs } from '../components/ui/Tabs';
import { EmptyState } from '../components/ui/EmptyState';
import { PostCard } from '../components/domain/PostCard';
import { RecordCard } from '../components/domain/RecordCard';
import { api } from '../services/api';
import type { Challenge, HobbyRecord, Post, ResourceItem } from '../types';

export function SavedPage() {
  const [tab, setTab] = useState<'records' | 'posts' | 'resources' | 'challenges'>('records');

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['saved', tab],
    queryFn: async () => (await api.get(`/saved?tab=${tab}`)).data.data,
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-[0.15em] text-muted">
            Personal library
          </p>
          <h1 className="mt-1 font-editorial text-4xl font-medium tracking-[-0.035em] text-ink sm:text-5xl">
            Saved
          </h1>
        </div>

        <Tabs
          tabs={[
            { id: 'records', label: 'Records' },
            { id: 'posts', label: 'Posts' },
            { id: 'resources', label: 'Resources' },
            { id: 'challenges', label: 'Challenges' },
          ]}
          active={tab}
          onChange={(id) => setTab(id as 'records' | 'posts' | 'resources' | 'challenges')}
        />

        {isLoading ? (
          <p className="text-sm text-muted">Loading saved items…</p>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Bookmark className="size-6" />}
            title={`No saved ${tab} yet`}
            description="Bookmark records, posts, learning resources, or challenges to revisit them here."
          />
        ) : tab === 'records' ? (
          <div className="space-y-4">
            {(items as HobbyRecord[]).map((r) => (
              <RecordCard key={r.id} record={r} />
            ))}
          </div>
        ) : tab === 'posts' ? (
          <div className="space-y-4">
            {(items as Post[]).map((p) => (
              <PostCard key={p.id} post={p} />
            ))}
          </div>
        ) : tab === 'resources' ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {(items as ResourceItem[]).map((r) => (
              <Card key={r.id} className="p-5">
                <Badge>{r.resource_type}</Badge>
                <h3 className="mt-2 font-editorial text-2xl font-medium text-ink">{r.title}</h3>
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
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {(items as Challenge[]).map((c) => (
              <Card key={c.id} className="p-5">
                <Badge>{c.phase}</Badge>
                <Link to={`/challenges/${c.slug}`} className="mt-2 block">
                  <h3 className="font-editorial text-2xl font-medium text-ink hover:underline">
                    {c.title}
                  </h3>
                </Link>
                <p className="mt-1 text-sm text-muted">{c.description}</p>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
