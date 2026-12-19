import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark } from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Textarea } from '../components/ui/Input';
import { Avatar } from '../components/ui/Avatar';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatRelativeTime } from '../utils/date';
import type { Challenge } from '../types';

export function ChallengeDetailPage() {
  const { challengeId: slug } = useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState('');

  const { data: challenge, isLoading } = useQuery<Challenge>({
    queryKey: ['challenge', slug],
    queryFn: async () => (await api.get(`/challenges/${slug}`)).data.data,
  });

  const joinMutation = useMutation({
    mutationFn: async () => {
      if (challenge?.is_joined) {
        await api.delete(`/challenges/${slug}/join`);
      } else {
        await api.post(`/challenges/${slug}/join`);
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['challenge', slug] }),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!challenge) return;
      if (challenge.saved_by_me) {
        await api.delete(`/saved/challenges/${challenge.id}`);
      } else {
        await api.post(`/saved/challenges/${challenge.id}`);
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['challenge', slug] }),
  });

  const submitMutation = useMutation({
    mutationFn: async () =>
      api.post(`/challenges/${slug}/submissions`, { notes }),
    onSuccess: () => {
      setNotes('');
      queryClient.invalidateQueries({ queryKey: ['challenge', slug] });
    },
  });

  if (isLoading || !challenge) {
    return (
      <AppShell>
        <Card className="p-8 text-center text-sm text-muted">Loading challenge…</Card>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <Link to="/challenges" className="inline-block text-xs font-bold text-muted hover:text-ink">
          ← Back to challenges
        </Link>

        <Card>
          <div className="h-52 overflow-hidden bg-wash sm:h-64">
            {challenge.cover_url && (
              <img
                src={challenge.cover_url}
                alt={challenge.title}
                className="h-full w-full object-cover"
              />
            )}
          </div>
          <div className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex gap-2">
                  {challenge.hobby_name && <Badge>{challenge.hobby_name}</Badge>}
                  <Badge>{challenge.phase}</Badge>
                </div>
                <h1 className="mt-2 font-editorial text-4xl font-medium tracking-[-0.035em] text-ink">
                  {challenge.title}
                </h1>
                <p className="mt-2 max-w-2xl text-sm text-muted">{challenge.description}</p>
                <p className="mt-2 text-xs font-bold text-ink">
                  {challenge.start_date} – {challenge.end_date} · {challenge.participant_count}{' '}
                  participants
                </p>
              </div>

              {user && (
                <div className="flex gap-2">
                  <Button
                    variant={challenge.is_joined ? 'soft' : 'primary'}
                    onClick={() => joinMutation.mutate()}
                  >
                    {challenge.is_joined ? 'Joined' : 'Join challenge'}
                  </Button>
                  <Button variant="outline" onClick={() => saveMutation.mutate()}>
                    <Bookmark className={`size-4 ${challenge.saved_by_me ? 'fill-current' : ''}`} />
                  </Button>
                </div>
              )}
            </div>
          </div>
        </Card>

        {challenge.how_it_works.length > 0 && (
          <Card className="p-6">
            <h2 className="font-editorial text-2xl font-medium text-ink">How it works</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-ink">
              {challenge.how_it_works.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </Card>
        )}

        {user && (
          <Card className="p-6">
            <h2 className="font-editorial text-2xl font-medium text-ink">Submit progress</h2>
            <div className="mt-3 space-y-3">
              <Textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Share what you practiced today for this challenge…"
              />
              <Button
                variant="primary"
                disabled={!notes.trim() || submitMutation.isPending}
                onClick={() => submitMutation.mutate()}
              >
                Post progress update
              </Button>
            </div>
          </Card>
        )}

        <Card className="p-6">
          <h2 className="font-editorial text-2xl font-medium text-ink">
            Recent submissions ({challenge.submissions?.length || 0})
          </h2>
          <div className="mt-4 space-y-3">
            {(challenge.submissions || []).map((s) => (
              <div key={s.id} className="rounded-xl border border-edge bg-wash p-4">
                <div className="flex items-center gap-2.5">
                  <Avatar src={s.user.avatar_url} name={s.user.full_name} size="sm" />
                  <span className="text-sm font-bold text-ink">{s.user.full_name}</span>
                  <span className="text-xs text-muted">{formatRelativeTime(s.created_at)}</span>
                </div>
                <p className="mt-2 text-sm text-ink">{s.notes}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
