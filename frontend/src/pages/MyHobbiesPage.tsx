import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, FolderKanban, Globe, Lock, Plus } from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { CreateSpaceModal } from '../components/domain/CreateSpaceModal';
import { CreateRecordModal } from '../components/domain/CreateRecordModal';
import { RecordCard } from '../components/domain/RecordCard';
import { ContributionGraph } from '../components/domain/ContributionGraph';
import { ProgressOverview } from '../components/domain/ProgressOverview';
import { api } from '../services/api';
import { formatCalendarDate } from '../utils/date';
import type { AggregatedActivityResponse, HobbyRecord, HobbySpace, Project } from '../types';

export function MyHobbiesPage() {
  const [spaceModalOpen, setSpaceModalOpen] = useState(false);
  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [activityYear, setActivityYear] = useState(() => new Date().getUTCFullYear());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const { data: spaces = [], isLoading: spacesLoading } = useQuery<HobbySpace[]>({
    queryKey: ['my-spaces'],
    queryFn: async () => (await api.get('/spaces')).data.data,
  });

  const { data: activityData, isLoading: activityLoading } = useQuery<AggregatedActivityResponse>({
    queryKey: ['my-activity', activityYear],
    queryFn: async () => (await api.get(`/spaces/activity?year=${activityYear}`)).data.data,
  });

  const { data: dateRecordsRes, isLoading: dateRecordsLoading } = useQuery({
    queryKey: ['records', 'mine', 'date', selectedDate],
    queryFn: async () =>
      (await api.get(`/records?scope=mine&date=${selectedDate}&per_page=50`)).data,
    enabled: Boolean(selectedDate),
  });

  const { data: recordsRes } = useQuery({
    queryKey: ['records', 'mine'],
    queryFn: async () => (await api.get('/records?scope=mine&per_page=8')).data,
  });

  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ['projects', 'mine'],
    queryFn: async () => (await api.get('/projects?scope=mine')).data.data,
  });

  const recentRecords: HobbyRecord[] = recordsRes?.data ?? [];
  const selectedDateRecords: HobbyRecord[] = dateRecordsRes?.data ?? [];
  const selectedDayInfo = selectedDate
    ? activityData?.days.find((d) => d.date === selectedDate) ?? null
    : null;

  return (
    <AppShell>
      <div className="space-y-8">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[12px] font-bold uppercase tracking-[0.15em] text-muted">
              Personal workspace
            </p>
            <h1 className="mt-1 font-editorial text-4xl font-medium tracking-[-0.035em] text-ink sm:text-5xl">
              My Hobbies
            </h1>
            <p className="mt-1.5 max-w-xl text-sm text-muted">
              Your private and public spaces to document what you make, practice, and learn—at
              your own pace.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {spaces.length > 0 && (
              <Button variant="soft" onClick={() => setRecordModalOpen(true)}>
                <Plus className="size-4" /> Add record
              </Button>
            )}
            <Button variant="primary" onClick={() => setSpaceModalOpen(true)}>
              <Plus className="size-4" /> New hobby space
            </Button>
          </div>
        </div>

        {/* Overall Progress & Aggregated Activity */}
        <section className="space-y-4">
          <div>
            <h2 className="font-editorial text-2xl font-medium tracking-[-0.03em] text-ink">
              Overall Journey
            </h2>
            <p className="text-xs text-muted">
              Combined documentation across all of your Hobby Spaces. Open any space below to view its individual graph and timeline.
            </p>
          </div>

          <ProgressOverview
            totalRecords={activityData?.total_records ?? 0}
            totalProjects={activityData?.total_projects ?? projects.length}
            completedProjects={activityData?.completed_projects ?? 0}
            totalSpaces={activityData?.total_spaces ?? spaces.length}
            firstActivityDate={activityData?.first_activity_date ?? null}
            lastActivityDate={activityData?.last_activity_date ?? null}
          />

          <ContributionGraph
            title="All hobbies activity"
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

          {selectedDate && (
            <Card className="space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-editorial text-2xl font-medium text-ink">
                    {formatCalendarDate(selectedDate)}
                  </h3>
                  {selectedDayInfo && selectedDayInfo.spaces.length > 0 ? (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-muted">Active hobbies:</span>
                      {selectedDayInfo.spaces.map((s) => (
                        <Link key={s.space_id} to={`/my-hobbies/${s.space_id}`}>
                          <Badge>
                            {s.space_name} ({s.count})
                          </Badge>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-muted">No hobbies had activity on this date.</p>
                  )}
                </div>
                <Button variant="outline" size="sm" onClick={() => setSelectedDate(null)}>
                  Close
                </Button>
              </div>

              {dateRecordsLoading ? (
                <p className="text-sm text-muted">Loading records…</p>
              ) : selectedDateRecords.length > 0 ? (
                <div className="space-y-3">
                  {selectedDateRecords.map((r) => (
                    <RecordCard key={r.id} record={r} showAuthor={false} />
                  ))}
                </div>
              ) : null}
            </Card>
          )}
        </section>

        {/* Hobby Spaces Grid */}
        <section>
          <h2 className="mb-4 font-editorial text-2xl font-medium tracking-[-0.03em] text-ink">
            Your Hobby Spaces
          </h2>
          {spacesLoading ? (
            <p className="text-sm text-muted">Loading your hobby spaces…</p>
          ) : spaces.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="size-6" />}
              title="Create your first Hobby Space"
              description="Start a dedicated space for any hobby—photography, baking, guitar, gardening, or anything else."
              action={
                <Button variant="primary" onClick={() => setSpaceModalOpen(true)}>
                  <Plus className="size-4" /> Create Hobby Space
                </Button>
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {spaces.map((space) => (
                <Card key={space.id} className="flex flex-col">
                  <Link
                    to={`/my-hobbies/${space.id}`}
                    className="block h-32 overflow-hidden bg-wash"
                  >
                    {space.cover_url ? (
                      <img
                        src={space.cover_url}
                        alt={space.name}
                        className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center bg-decant/25 font-editorial text-3xl text-plum">
                        {space.name[0]}
                      </div>
                    )}
                  </Link>
                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-center justify-between gap-2">
                      <Badge>
                        {space.visibility === 'private' ? (
                          <>
                            <Lock className="size-3" /> Private
                          </>
                        ) : (
                          <>
                            <Globe className="size-3" /> Public
                          </>
                        )}
                      </Badge>
                      <span className="text-xs font-bold text-muted">
                        {space.record_count} {space.record_count === 1 ? 'record' : 'records'}
                      </span>
                    </div>
                    <Link to={`/my-hobbies/${space.id}`} className="mt-2.5 block">
                      <h3 className="font-editorial text-2xl font-medium tracking-[-0.03em] text-ink hover:underline">
                        {space.name}
                      </h3>
                    </Link>
                    <p className="mt-1.5 flex-1 text-sm text-muted">
                      {space.description || 'Your personal archive for this hobby.'}
                    </p>
                    <div className="mt-4 flex items-center justify-between border-t border-edge pt-3 text-xs font-bold text-muted">
                      <span>{space.project_count} projects</span>
                      <Link
                        to={`/my-hobbies/${space.id}`}
                        className="text-ink hover:underline"
                      >
                        Open space →
                      </Link>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>

        {/* Recently Updated Projects */}
        {projects.length > 0 && (
          <section>
            <h2 className="mb-4 font-editorial text-2xl font-medium tracking-[-0.03em] text-ink">
              Active Projects
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {projects.slice(0, 3).map((p) => (
                <Card key={p.id} className="p-5">
                  <div className="flex items-center justify-between gap-2">
                    <Badge>
                      <FolderKanban className="size-3" /> {p.hobby_space_name}
                    </Badge>
                    <Badge>{p.visibility}</Badge>
                  </div>
                  <Link to={`/projects/${p.id}`} className="mt-2.5 block">
                    <h3 className="font-editorial text-xl font-medium text-ink hover:underline">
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
          </section>
        )}

        {/* Recent Records Archive */}
        <section>
          <h2 className="mb-4 font-editorial text-2xl font-medium tracking-[-0.03em] text-ink">
            Recent Records
          </h2>
          {recentRecords.length === 0 ? (
            <Card className="p-6 text-sm text-muted">
              No records yet. Open a Hobby Space or click &ldquo;Add record&rdquo; to document your
              first session.
            </Card>
          ) : (
            <div className="space-y-4">
              {recentRecords.map((r) => (
                <RecordCard key={r.id} record={r} showAuthor={false} />
              ))}
            </div>
          )}
        </section>
      </div>

      <CreateSpaceModal open={spaceModalOpen} onClose={() => setSpaceModalOpen(false)} />
      <CreateRecordModal open={recordModalOpen} onClose={() => setRecordModalOpen(false)} />
    </AppShell>
  );
}
