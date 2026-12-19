import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus, Trash2 } from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { ProgressBar } from '../components/ui/ProgressBar';
import { Input, Textarea } from '../components/ui/Input';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatRelativeTime } from '../utils/date';
import type { LearningJourney } from '../types';

export function JourneyDetailPage() {
  const { journeyId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [newMilestone, setNewMilestone] = useState('');
  const [newNote, setNewNote] = useState('');

  const { data: journey, isLoading, isError } = useQuery<LearningJourney>({
    queryKey: ['journey', journeyId],
    queryFn: async () => (await api.get(`/journeys/${journeyId}`)).data.data,
  });

  const toggleMilestone = useMutation({
    mutationFn: async ({ id, is_completed }: { id: number; is_completed: boolean }) =>
      api.put(`/journeys/${journeyId}/milestones/${id}`, { is_completed }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['journey', journeyId] });
      queryClient.invalidateQueries({ queryKey: ['journeys'] });
    },
  });

  const addMilestone = useMutation({
    mutationFn: async () =>
      api.post(`/journeys/${journeyId}/milestones`, { title: newMilestone }),
    onSuccess: () => {
      setNewMilestone('');
      queryClient.invalidateQueries({ queryKey: ['journey', journeyId] });
      queryClient.invalidateQueries({ queryKey: ['journeys'] });
    },
  });

  const addNote = useMutation({
    mutationFn: async () =>
      api.post(`/journeys/${journeyId}/notes`, { content: newNote }),
    onSuccess: () => {
      setNewNote('');
      queryClient.invalidateQueries({ queryKey: ['journey', journeyId] });
    },
  });

  const deleteJourney = useMutation({
    mutationFn: async () => api.delete(`/journeys/${journeyId}`),
    onSuccess: () => navigate('/learning'),
  });

  if (isLoading) {
    return (
      <AppShell>
        <Card className="p-8 text-center text-sm text-muted">Loading journey…</Card>
      </AppShell>
    );
  }

  if (isError || !journey) {
    return (
      <AppShell>
        <Card className="p-8 text-center text-sm text-muted">
          This learning journey is private or unavailable.
        </Card>
      </AppShell>
    );
  }

  const isOwner = user?.id === journey.user_id;

  return (
    <AppShell>
      <div className="space-y-6">
        <Link to="/learning" className="inline-block text-xs font-bold text-muted hover:text-ink">
          ← Back to learning journeys
        </Link>

        <Card className="p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap gap-2">
                {journey.hobby_name && <Badge>{journey.hobby_name}</Badge>}
                <Badge>{journey.status}</Badge>
                <Badge>{journey.visibility}</Badge>
              </div>
              <h1 className="mt-2 font-editorial text-4xl font-medium tracking-[-0.035em] text-ink">
                {journey.title}
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-muted">{journey.description}</p>
            </div>
            {isOwner && (
              <Button variant="outline" size="sm" onClick={() => deleteJourney.mutate()}>
                <Trash2 className="size-4" /> Delete
              </Button>
            )}
          </div>

          <div className="mt-5 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-ink">
              <span>
                {journey.completed_milestones} of {journey.total_milestones} milestones completed
              </span>
              <span>{journey.progress_percent}%</span>
            </div>
            <ProgressBar value={journey.progress_percent} />
          </div>
        </Card>

        {/* Milestones */}
        <Card className="p-6">
          <h2 className="font-editorial text-2xl font-medium text-ink">Milestones</h2>
          <div className="mt-4 space-y-2.5">
            {(journey.milestones || []).map((m) => (
              <div
                key={m.id}
                className="flex items-center gap-3 rounded-xl border border-edge bg-wash px-4 py-3"
              >
                <button
                  type="button"
                  disabled={!isOwner || toggleMilestone.isPending}
                  onClick={() =>
                    toggleMilestone.mutate({ id: m.id, is_completed: !m.is_completed })
                  }
                  className={`flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors ${
                    m.is_completed
                      ? 'border-plum bg-plum text-blossom'
                      : 'border-moon bg-paper text-transparent'
                  }`}
                  aria-label={`Mark ${m.title} as ${m.is_completed ? 'incomplete' : 'complete'}`}
                >
                  <Check className="size-3.5" />
                </button>
                <span
                  className={`flex-1 text-sm font-medium ${
                    m.is_completed ? 'text-muted line-through' : 'text-ink'
                  }`}
                >
                  {m.title}
                </span>
              </div>
            ))}
          </div>

          {isOwner && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (newMilestone.trim()) addMilestone.mutate();
              }}
              className="mt-4 flex gap-2"
            >
              <Input
                value={newMilestone}
                onChange={(e) => setNewMilestone(e.target.value)}
                placeholder="Add a new milestone…"
              />
              <Button type="submit" variant="soft" disabled={!newMilestone.trim()}>
                <Plus className="size-4" /> Add
              </Button>
            </form>
          )}
        </Card>

        {/* Learning Notes */}
        <Card className="p-6">
          <h2 className="font-editorial text-2xl font-medium text-ink">Learning notes</h2>
          {isOwner && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (newNote.trim()) addNote.mutate();
              }}
              className="mt-4 space-y-2"
            >
              <Textarea
                rows={2}
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                placeholder="Record a practice insight or reflection…"
              />
              <Button type="submit" variant="primary" size="sm" disabled={!newNote.trim()}>
                Save note
              </Button>
            </form>
          )}

          <div className="mt-4 space-y-3">
            {(journey.notes || []).length === 0 ? (
              <p className="text-sm text-muted">No learning notes recorded yet.</p>
            ) : (
              journey.notes?.map((n) => (
                <div key={n.id} className="rounded-xl border border-edge bg-wash p-4">
                  <p className="text-sm leading-relaxed text-ink">{n.content}</p>
                  <p className="mt-1.5 text-xs text-muted">{formatRelativeTime(n.created_at)}</p>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
