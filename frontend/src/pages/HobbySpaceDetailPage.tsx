import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderKanban, Globe, Lock, Plus, Trash2 } from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Tabs } from '../components/ui/Tabs';
import { Input, Select, Textarea } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import { RecordCard } from '../components/domain/RecordCard';
import { CreateRecordModal } from '../components/domain/CreateRecordModal';
import { ContributionGraph } from '../components/domain/ContributionGraph';
import { ProgressOverview } from '../components/domain/ProgressOverview';
import { HobbyTimeline } from '../components/domain/HobbyTimeline';
import { VisualGallery } from '../components/domain/VisualGallery';
import { SpaceMilestones } from '../components/domain/SpaceMilestones';
import { api } from '../services/api';
import { formatCalendarDate } from '../utils/date';
import type { HobbyRecord, HobbySpace, Project, SpaceActivityResponse } from '../types';

export function HobbySpaceDetailPage() {
  const { spaceId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('overview');
  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [activityYear, setActivityYear] = useState(() => new Date().getUTCFullYear());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  // Project modal state
  const [projTitle, setProjTitle] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projVisibility, setProjVisibility] = useState<'private' | 'public' | 'followers'>('private');

  // Space settings state
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editVisibility, setEditVisibility] = useState<'private' | 'public' | 'followers'>('private');
  const [editTags, setEditTags] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  const { data: space, isLoading, isError } = useQuery<HobbySpace>({
    queryKey: ['space', spaceId],
    queryFn: async () => (await api.get(`/spaces/${spaceId}`)).data.data,
  });

  useEffect(() => {
    if (!space) return;
    setEditName(space.name);
    setEditDesc(space.description);
    setEditVisibility(space.visibility);
    setEditTags((space.tags || []).join(', '));
  }, [space]);

  const { data: activityData, isLoading: activityLoading } = useQuery<SpaceActivityResponse>({
    queryKey: ['space-activity', spaceId, activityYear],
    queryFn: async () =>
      (await api.get(`/spaces/${spaceId}/activity?year=${activityYear}`)).data.data,
    enabled: Boolean(space),
  });

  const { data: selectedDateRecordsRes, isLoading: dateRecordsLoading } = useQuery({
    queryKey: ['records', 'space', spaceId, 'date', selectedDate],
    queryFn: async () =>
      (await api.get(`/records?space_id=${spaceId}&date=${selectedDate}&per_page=50`)).data,
    enabled: Boolean(space && selectedDate && tab === 'overview'),
  });

  const { data: recentRecordsRes } = useQuery({
    queryKey: ['records', 'space-recent', spaceId],
    queryFn: async () => (await api.get(`/records?space_id=${spaceId}&per_page=3`)).data,
    enabled: Boolean(space && tab === 'overview' && !selectedDate),
  });

  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ['projects', spaceId],
    queryFn: async () => (await api.get(`/projects?space_id=${spaceId}`)).data.data,
    enabled: Boolean(space),
  });

  const createProject = useMutation({
    mutationFn: async () =>
      api.post('/projects', {
        hobby_space_id: Number(spaceId),
        title: projTitle,
        description: projDesc,
        visibility: projVisibility,
      }),
    onSuccess: () => {
      setProjTitle('');
      setProjDesc('');
      setProjectModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['projects', spaceId] });
      queryClient.invalidateQueries({ queryKey: ['space', spaceId] });
    },
  });

  const updateSpace = useMutation({
    mutationFn: async () =>
      api.put(`/spaces/${spaceId}`, {
        name: editName,
        description: editDesc,
        visibility: editVisibility,
        tags: editTags,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['space', spaceId] });
      queryClient.invalidateQueries({ queryKey: ['my-spaces'] });
      setSavedNotice('Space settings saved.');
      setTimeout(() => setSavedNotice(''), 2500);
    },
  });

  const deleteSpace = useMutation({
    mutationFn: async () => api.delete(`/spaces/${spaceId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-spaces'] });
      navigate('/my-hobbies');
    },
  });

  if (isLoading) {
    return (
      <AppShell>
        <Card className="p-8 text-center text-sm text-muted">Loading Hobby Space…</Card>
      </AppShell>
    );
  }

  if (isError || !space) {
    return (
      <AppShell>
        <Card className="p-8 text-center text-sm text-muted">
          This Hobby Space is private or unavailable.
        </Card>
      </AppShell>
    );
  }

  const recentRecords: HobbyRecord[] = recentRecordsRes?.data ?? [];
  const selectedDateRecords: HobbyRecord[] = selectedDateRecordsRes?.data ?? [];

  return (
    <AppShell>
      <div className="space-y-6">
        <Link to="/my-hobbies" className="inline-block text-xs font-bold text-muted hover:text-ink">
          ← Back to My Hobbies
        </Link>

        {/* Space Header */}
        <Card>
          {space.cover_url && (
            <div className="h-44 overflow-hidden bg-wash sm:h-52">
              <img src={space.cover_url} alt={space.name} className="h-full w-full object-cover" />
            </div>
          )}
          <div className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge>
                    {space.visibility === 'private' ? (
                      <>
                        <Lock className="size-3" /> Private Space
                      </>
                    ) : space.visibility === 'followers' ? (
                      <>
                        <Globe className="size-3" /> Followers Only
                      </>
                    ) : (
                      <>
                        <Globe className="size-3" /> Public Space
                      </>
                    )}
                  </Badge>
                  {space.started_at && (
                    <span className="text-xs font-bold text-muted">
                      Started {formatCalendarDate(space.started_at)}
                    </span>
                  )}
                </div>
                <h1 className="mt-2 font-editorial text-4xl font-medium tracking-[-0.035em] text-ink">
                  {space.name}
                </h1>
                {space.description && (
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
                    {space.description}
                  </p>
                )}
                {space.tags.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {space.tags.map((t) => (
                      <Badge key={t}>#{t}</Badge>
                    ))}
                  </div>
                )}
              </div>

              {space.is_owner && (
                <div className="flex flex-wrap gap-2">
                  <Button variant="soft" onClick={() => setProjectModalOpen(true)}>
                    <FolderKanban className="size-4" /> New project
                  </Button>
                  <Button variant="primary" onClick={() => setRecordModalOpen(true)}>
                    <Plus className="size-4" /> Add record
                  </Button>
                </div>
              )}
            </div>
          </div>
        </Card>

        <Tabs
          tabs={[
            { id: 'overview', label: 'Overview' },
            { id: 'timeline', label: 'Timeline', count: space.record_count },
            { id: 'projects', label: 'Projects', count: space.project_count },
            { id: 'gallery', label: 'Gallery' },
            { id: 'milestones', label: 'Milestones' },
            ...(space.is_owner ? [{ id: 'settings', label: 'Settings' }] : []),
          ]}
          active={tab}
          onChange={setTab}
        />

        {tab === 'overview' && (
          <div className="space-y-6">
            <ProgressOverview
              totalRecords={activityData?.total_records ?? space.record_count}
              totalProjects={activityData?.total_projects ?? space.project_count}
              completedProjects={activityData?.completed_projects ?? 0}
              startedAt={activityData?.started_at ?? space.started_at}
              firstActivityDate={activityData?.first_activity_date ?? null}
              lastActivityDate={activityData?.last_activity_date ?? null}
            />

            <ContributionGraph
              year={activityYear}
              availableYears={activityData?.available_years ?? [activityYear]}
              onYearChange={(y) => {
                setActivityYear(y);
                setSelectedDate(null);
              }}
              days={activityData?.days ?? []}
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
              totalInYear={activityData?.total_records_in_year}
              activeDaysInYear={activityData?.active_days_in_year}
              isLoading={activityLoading}
            />

            {selectedDate ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-editorial text-2xl font-medium text-ink">
                    Activity on {formatCalendarDate(selectedDate)}
                  </h3>
                  <Button variant="outline" size="sm" onClick={() => setTab('timeline')}>
                    View in Timeline
                  </Button>
                </div>
                {dateRecordsLoading ? (
                  <Card className="p-6 text-sm text-muted">Loading records for this date…</Card>
                ) : selectedDateRecords.length === 0 ? (
                  <Card className="p-6 text-sm text-muted">
                    No documented records on {formatCalendarDate(selectedDate)}.
                  </Card>
                ) : (
                  <div className="space-y-4">
                    {selectedDateRecords.map((r) => (
                      <RecordCard key={r.id} record={r} showAuthor={false} />
                    ))}
                  </div>
                )}
              </div>
            ) : recentRecords.length > 0 ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-editorial text-2xl font-medium text-ink">
                    Recent Entries
                  </h3>
                  <Button variant="outline" size="sm" onClick={() => setTab('timeline')}>
                    Browse full timeline →
                  </Button>
                </div>
                <div className="space-y-4">
                  {recentRecords.map((r) => (
                    <RecordCard key={r.id} record={r} showAuthor={false} />
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}

        {tab === 'timeline' && (
          <HobbyTimeline
            spaceId={space.id}
            isOwner={space.is_owner}
            selectedDate={selectedDate}
            onClearSelectedDate={() => setSelectedDate(null)}
            onAddRecord={() => setRecordModalOpen(true)}
          />
        )}

        {tab === 'projects' && (
          <div className="space-y-4">
            {projects.length === 0 ? (
              <EmptyState
                icon={<FolderKanban className="size-6" />}
                title="No projects yet"
                description="Projects are completely optional—use them when you want to group records for a specific creation or goal."
                action={
                  space.is_owner ? (
                    <Button variant="primary" onClick={() => setProjectModalOpen(true)}>
                      Create a project
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {projects.map((p) => (
                  <Card key={p.id} className="p-5">
                    <div className="flex items-center justify-between">
                      <Badge>{p.status}</Badge>
                      <Badge>{p.visibility}</Badge>
                    </div>
                    <Link to={`/projects/${p.id}`} className="mt-2.5 block">
                      <h3 className="font-editorial text-2xl font-medium text-ink hover:underline">
                        {p.title}
                      </h3>
                    </Link>
                    <p className="mt-1 text-sm text-muted">{p.description}</p>
                    <p className="mt-3 text-xs font-bold text-muted">
                      {p.record_count} {p.record_count === 1 ? 'record' : 'records'}
                    </p>
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'gallery' && (
          <VisualGallery spaceId={space.id} projects={projects} />
        )}

        {tab === 'milestones' && (
          <SpaceMilestones space={space} />
        )}

        {tab === 'settings' && space.is_owner && (
          <Card className="space-y-4 p-6">
            {savedNotice && (
              <div className="rounded-xl border border-edge bg-wash px-4 py-2 text-xs font-bold text-ink">
                {savedNotice}
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-bold text-muted">Hobby name</label>
              <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-muted">Description</label>
              <Textarea rows={3} value={editDesc} onChange={(e) => setEditDesc(e.target.value)} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-muted">Privacy</label>
                <Select
                  value={editVisibility}
                  onChange={(e) =>
                    setEditVisibility(e.target.value as 'private' | 'public' | 'followers')
                  }
                >
                  <option value="private">Private (only you)</option>
                  <option value="followers">Followers only</option>
                  <option value="public">Public (discoverable)</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-muted">Tags</label>
                <Input value={editTags} onChange={(e) => setEditTags(e.target.value)} />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Button variant="danger" size="sm" onClick={() => deleteSpace.mutate()}>
                <Trash2 className="size-4" /> Delete Hobby Space
              </Button>
              <Button variant="primary" onClick={() => updateSpace.mutate()}>
                Save changes
              </Button>
            </div>
          </Card>
        )}
      </div>

      <CreateRecordModal
        open={recordModalOpen}
        onClose={() => setRecordModalOpen(false)}
        defaultSpaceId={space.id}
      />

      <Modal
        open={projectModalOpen}
        onClose={() => setProjectModalOpen(false)}
        title="Create a Project"
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-muted">Project title</label>
            <Input
              value={projTitle}
              onChange={(e) => setProjTitle(e.target.value)}
              placeholder="e.g., Autumn Pocket Sketchbook"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-muted">Description</label>
            <Textarea
              rows={3}
              value={projDesc}
              onChange={(e) => setProjDesc(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-muted">Privacy</label>
            <Select
              value={projVisibility}
              onChange={(e) =>
                setProjVisibility(e.target.value as 'private' | 'public' | 'followers')
              }
            >
              <option value="private">Private</option>
              <option value="followers">Followers only</option>
              <option value="public">Public</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setProjectModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!projTitle.trim() || createProject.isPending}
              onClick={() => createProject.mutate()}
            >
              Create project
            </Button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
