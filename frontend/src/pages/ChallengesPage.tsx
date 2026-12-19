import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Trophy } from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Tabs } from '../components/ui/Tabs';
import { EmptyState } from '../components/ui/EmptyState';
import { api } from '../services/api';
import type { Challenge } from '../types';

export function ChallengesPage() {
  const [tab, setTab] = useState('featured');

  const { data: challenges = [], isLoading } = useQuery<Challenge[]>({
    queryKey: ['challenges', tab],
    queryFn: async () => (await api.get(`/challenges?tab=${tab}`)).data.data,
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-[0.15em] text-muted">
            Practice prompts
          </p>
          <h1 className="mt-1 font-editorial text-4xl font-medium tracking-[-0.035em] text-ink sm:text-5xl">
            Challenges
          </h1>
        </div>

        <Tabs
          tabs={[
            { id: 'featured', label: 'Featured' },
            { id: 'active', label: 'Active' },
            { id: 'upcoming', label: 'Upcoming' },
            { id: 'completed', label: 'Completed' },
            { id: 'my', label: 'My Challenges' },
          ]}
          active={tab}
          onChange={setTab}
        />

        {isLoading ? (
          <p className="text-sm text-muted">Loading challenges…</p>
        ) : challenges.length === 0 ? (
          <EmptyState
            icon={<Trophy className="size-6" />}
            title="No challenges in this tab"
            description="Check Active or Featured challenges to join a community prompt."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {challenges.map((c) => (
              <Card key={c.id} className="flex flex-col">
                <Link to={`/challenges/${c.slug}`} className="block h-36 overflow-hidden bg-wash">
                  {c.cover_url && (
                    <img src={c.cover_url} alt={c.title} className="h-full w-full object-cover" />
                  )}
                </Link>
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center gap-2">
                    {c.hobby_name && <Badge>{c.hobby_name}</Badge>}
                    <Badge>{c.phase}</Badge>
                  </div>
                  <Link to={`/challenges/${c.slug}`} className="mt-2.5 block">
                    <h3 className="font-editorial text-2xl font-medium tracking-[-0.03em] text-ink hover:underline">
                      {c.title}
                    </h3>
                  </Link>
                  <p className="mt-1.5 flex-1 text-sm text-muted">{c.description}</p>
                  <div className="mt-4 flex items-center justify-between pt-2">
                    <span className="text-xs font-bold text-ink">
                      {c.participant_count} participants
                    </span>
                    <Link to={`/challenges/${c.slug}`}>
                      <Button variant={c.is_joined ? 'soft' : 'outline'} size="sm">
                        {c.is_joined ? 'Joined' : 'View'}
                      </Button>
                    </Link>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
