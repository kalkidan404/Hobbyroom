import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { CommunityCard } from '../components/domain/CommunityCard';
import { EmptyState } from '../components/ui/EmptyState';
import { Button } from '../components/ui/Button';
import { api } from '../services/api';
import type { Community } from '../types';

export function MyCommunitiesPage() {
  const { data: communities = [], isLoading } = useQuery<Community[]>({
    queryKey: ['my-communities'],
    queryFn: async () => (await api.get('/communities/my')).data.data,
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[12px] font-bold uppercase tracking-[0.15em] text-muted">
              Your circles
            </p>
            <h1 className="mt-1 font-editorial text-4xl font-medium tracking-[-0.035em] text-ink sm:text-5xl">
              My Communities
            </h1>
          </div>
          <Link to="/explore">
            <Button variant="outline">Find more communities</Button>
          </Link>
        </div>

        {isLoading ? (
          <p className="text-sm text-muted">Loading your communities…</p>
        ) : communities.length === 0 ? (
          <EmptyState
            icon={<Users className="size-6" />}
            title="You haven't joined any communities yet"
            description="Explore hobbies and join rooms where people share what they're practicing."
            action={
              <Link to="/explore">
                <Button variant="primary">Explore communities</Button>
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {communities.map((c) => (
              <CommunityCard key={c.id} community={c} />
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
