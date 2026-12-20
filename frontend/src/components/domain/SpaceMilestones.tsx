import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Input, Textarea } from '../ui/Input';
import { EmptyState } from '../ui/EmptyState';
import { api } from '../../services/api';
import type { HobbySpace, LearningJourney, Milestone } from '../../types';

interface SpaceMilestonesProps {
  space: HobbySpace;
}

export function SpaceMilestones({ space }: SpaceMilestonesProps) {
  const queryClient = useQueryClient();
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');

  const { data: journeys = [], isLoading } = useQuery<LearningJourney[]>({
    queryKey: ['journeys', 'space', String(space.id)],
    queryFn: async () => (await api.get(`/journeys?space_id=${space.id}`)).data.data,
  });

  const milestones: { journeyId: number; milestone: Milestone }[] = journeys.flatMap((j) =>
    (j.milestones ?? []).map((m) => ({ journeyId: j.id, milestone: m })),
  );

  const addMilestone = useMutation({
    mutationFn: async () => {
      let targetJourneyId = journeys[0]?.id;
      if (!targetJourneyId) {
        const createdJourney = await api.post('/journeys', {
          hobby_space_id: space.id,
          title: `${space.name} Milestones`,
          description: 'Optional personal milestones for this hobby.',
          visibility: space.visibility === 'public' ? 'public' : 'private',
        });
        targetJourneyId = createdJourney.data.data.id;
      }
      await api.post(`/journeys/${targetJourneyId}/milestones`, {
        title: newTitle.trim(),
        description: newDesc.trim(),
      });
    },
    onSuccess: () => {
      setNewTitle('');
      setNewDesc('');
      queryClient.invalidateQueries({ queryKey: ['journeys', 'space', String(space.id)] });
    },
  });

  const updateMilestone = useMutation({
    mutationFn: async ({
      journeyId,
      milestoneId,
      payload,
    }: {
      journeyId: number;
      milestoneId: number;
      payload: { title?: string; description?: string; is_completed?: boolean };
    }) => {
      await api.put(`/journeys/${journeyId}/milestones/${milestoneId}`, payload);
    },
    onSuccess: () => {
      setEditingId(null);
      queryClient.invalidateQueries({ queryKey: ['journeys', 'space', String(space.id)] });
    },
  });

  const deleteMilestone = useMutation({
    mutationFn: async ({
      journeyId,
      milestoneId,
    }: {
      journeyId: number;
      milestoneId: number;
    }) => {
      await api.delete(`/journeys/${journeyId}/milestones/${milestoneId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['journeys', 'space', String(space.id)] });
    },
  });

  const completedCount = milestones.filter((item) => item.milestone.is_completed).length;

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-editorial text-2xl font-medium text-ink">
              Personal Milestones
            </h2>
            <p className="text-sm text-muted">
              Optional checkpoints you choose for yourself—no deadlines, no pressure.
            </p>
          </div>
          {milestones.length > 0 && (
            <span className="text-xs font-bold text-muted">
              {completedCount} of {milestones.length} reached
            </span>
          )}
        </div>

        {space.is_owner && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (newTitle.trim()) addMilestone.mutate();
            }}
            className="mt-4 space-y-2.5 border-t border-edge pt-4"
          >
            <div className="flex flex-wrap gap-2">
              <Input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., Finish my first 10 paintings, Learn 20 French words…"
                className="flex-1"
              />
              <Button
                type="submit"
                variant="primary"
                disabled={!newTitle.trim() || addMilestone.isPending}
              >
                <Plus className="size-4" /> Add milestone
              </Button>
            </div>
            <Input
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Optional note or reflection…"
            />
          </form>
        )}
      </Card>

      {isLoading ? (
        <Card className="p-8 text-center text-sm text-muted">Loading milestones…</Card>
      ) : milestones.length === 0 ? (
        <EmptyState
          title="No milestones yet"
          description="Milestones are completely optional. Add one whenever you want to mark a personal goal or achievement."
        />
      ) : (
        <div className="space-y-2.5">
          {milestones.map(({ journeyId, milestone }) => {
            const isEditing = editingId === milestone.id;
            return (
              <Card key={milestone.id} className="p-4">
                {isEditing ? (
                  <div className="space-y-2.5">
                    <Input
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      placeholder="Milestone title"
                    />
                    <Textarea
                      rows={2}
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      placeholder="Optional note"
                    />
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => setEditingId(null)}>
                        Cancel
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={!editTitle.trim() || updateMilestone.isPending}
                        onClick={() =>
                          updateMilestone.mutate({
                            journeyId,
                            milestoneId: milestone.id,
                            payload: { title: editTitle.trim(), description: editDesc.trim() },
                          })
                        }
                      >
                        Save
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        disabled={!space.is_owner || updateMilestone.isPending}
                        onClick={() =>
                          updateMilestone.mutate({
                            journeyId,
                            milestoneId: milestone.id,
                            payload: { is_completed: !milestone.is_completed },
                          })
                        }
                        aria-label={
                          milestone.is_completed
                            ? `Mark "${milestone.title}" incomplete`
                            : `Mark "${milestone.title}" complete`
                        }
                        className={`mt-0.5 flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-md border transition-colors disabled:cursor-default ${
                          milestone.is_completed
                            ? 'border-plum bg-plum text-blossom'
                            : 'border-moon bg-paper text-transparent hover:border-accent'
                        }`}
                      >
                        <Check className="size-3.5" />
                      </button>
                      <div>
                        <p
                          className={`text-sm font-bold ${
                            milestone.is_completed ? 'text-muted line-through' : 'text-ink'
                          }`}
                        >
                          {milestone.title}
                        </p>
                        {milestone.description && (
                          <p className="mt-0.5 text-xs text-muted">{milestone.description}</p>
                        )}
                      </div>
                    </div>

                    {space.is_owner && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(milestone.id);
                            setEditTitle(milestone.title);
                            setEditDesc(milestone.description || '');
                          }}
                          aria-label="Edit milestone"
                          className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-wash hover:text-ink"
                        >
                          <Pencil className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            deleteMilestone.mutate({ journeyId, milestoneId: milestone.id })
                          }
                          aria-label="Delete milestone"
                          className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-wash hover:text-ink"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
