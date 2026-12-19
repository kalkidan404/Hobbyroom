import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Lock, Plus } from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Tabs } from '../components/ui/Tabs';
import { ProgressBar } from '../components/ui/ProgressBar';
import { Modal } from '../components/ui/Modal';
import { Input, Select, Textarea } from '../components/ui/Input';
import { EmptyState } from '../components/ui/EmptyState';
import { api } from '../services/api';
import type { Hobby, LearningJourney } from '../types';

export function LearningPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('active');
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [hobbyId, setHobbyId] = useState('');
  const [visibility, setVisibility] = useState('public');
  const [milestonesText, setMilestonesText] = useState('');

  const { data: journeys = [], isLoading } = useQuery<LearningJourney[]>({
    queryKey: ['journeys', 'all'],
    queryFn: async () => (await api.get('/journeys?status=all')).data.data,
  });

  const { data: hobbies = [] } = useQuery<Hobby[]>({
    queryKey: ['hobbies'],
    queryFn: async () => (await api.get('/hobbies')).data.data,
    enabled: createOpen,
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const milestones = milestonesText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((m) => ({ title: m }));
      await api.post('/journeys', {
        title,
        description,
        hobby_id: hobbyId ? Number(hobbyId) : null,
        visibility,
        milestones,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['journeys'] });
      setTitle('');
      setDescription('');
      setMilestonesText('');
      setCreateOpen(false);
    },
  });

  const activeCount = journeys.filter((j) => j.status === 'active').length;
  const completedCount = journeys.filter((j) => j.status === 'completed').length;
  const totalMilestonesCompleted = journeys.reduce(
    (sum, j) => sum + j.completed_milestones,
    0,
  );

  const visibleJourneys =
    tab === 'all' ? journeys : journeys.filter((j) => j.status === tab);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[12px] font-bold uppercase tracking-[0.15em] text-muted">
              Progress & practice
            </p>
            <h1 className="mt-1 font-editorial text-4xl font-medium tracking-[-0.035em] text-ink sm:text-5xl">
              My Learning
            </h1>
          </div>
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" /> New journey
          </Button>
        </div>

        {/* 3-col stat summary */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="p-5">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">
              Active journeys
            </p>
            <p className="mt-2 font-editorial text-4xl font-medium text-ink">{activeCount}</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">
              Milestones completed
            </p>
            <p className="mt-2 font-editorial text-4xl font-medium text-ink">
              {totalMilestonesCompleted}
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">
              Completed journeys
            </p>
            <p className="mt-2 font-editorial text-4xl font-medium text-ink">{completedCount}</p>
          </Card>
        </div>

        <Tabs
          tabs={[
            { id: 'active', label: 'Active', count: activeCount },
            { id: 'completed', label: 'Completed', count: completedCount },
            { id: 'all', label: 'All journeys', count: journeys.length },
          ]}
          active={tab}
          onChange={setTab}
        />

        {isLoading ? (
          <p className="text-sm text-muted">Loading learning journeys…</p>
        ) : visibleJourneys.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="size-6" />}
            title="No learning journeys here"
            description="Break down a hobby you're learning into calm, trackable milestones."
            action={
              <Button variant="primary" onClick={() => setCreateOpen(true)}>
                Start a learning journey
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {visibleJourneys.map((j) => (
              <Card key={j.id} className="flex flex-col p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {j.hobby_name && <Badge>{j.hobby_name}</Badge>}
                    {j.visibility === 'private' && (
                      <Badge>
                        <Lock className="size-3" /> Private
                      </Badge>
                    )}
                  </div>
                  <span className="text-xs font-bold text-ink">{j.progress_percent}%</span>
                </div>
                <Link to={`/learning/${j.id}`} className="mt-3 block">
                  <h3 className="font-editorial text-2xl font-medium tracking-[-0.03em] text-ink hover:underline">
                    {j.title}
                  </h3>
                </Link>
                <p className="mt-1.5 flex-1 text-sm text-muted">{j.description}</p>
                <div className="mt-4 space-y-2">
                  <ProgressBar value={j.progress_percent} />
                  <p className="text-xs font-bold text-muted">
                    {j.completed_milestones} of {j.total_milestones} milestones completed
                  </p>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Start a learning journey">
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-muted">Journey title</label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Learning Piano from Scratch"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-muted">Description</label>
            <Textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What do you want to explore and practice?"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-muted">Hobby</label>
              <Select value={hobbyId} onChange={(e) => setHobbyId(e.target.value)}>
                <option value="">Select a hobby</option>
                {hobbies.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-muted">Visibility</label>
              <Select value={visibility} onChange={(e) => setVisibility(e.target.value)}>
                <option value="public">Public</option>
                <option value="private">Private</option>
              </Select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-muted">
              Initial milestones (one per line)
            </label>
            <Textarea
              rows={4}
              value={milestonesText}
              onChange={(e) => setMilestonesText(e.target.value)}
              placeholder={'Understand piano keys\nLearn basic notes\nPractice simple melodies'}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!title.trim() || createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              Create journey
            </Button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
