import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderKanban, Globe, Lock, Mail, MapPin } from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { Avatar } from '../components/ui/Avatar';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Tabs } from '../components/ui/Tabs';
import { ContributionGraph } from '../components/domain/ContributionGraph';
import { ProgressOverview } from '../components/domain/ProgressOverview';
import { RecordCard } from '../components/domain/RecordCard';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatCalendarDate, formatJoinedDate } from '../utils/date';
import type {
  AggregatedActivityResponse,
  Hobby,
  HobbyRecord,
  HobbySpace,
  Project,
  UserSummary,
} from '../types';

interface ProfileData extends UserSummary {
  is_own: boolean;
  is_following: boolean;
  follower_count: number;
  following_count: number;
  post_count: number;
  hobbies: Hobby[];
  spaces: HobbySpace[];
}

type ProfileTab = 'overview' | 'hobbies' | 'records' | 'projects';

export function ProfilePage() {
  const { username } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<ProfileTab>('overview');
  const [activityYear, setActivityYear] = useState(() => new Date().getUTCFullYear());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [recordsPage, setRecordsPage] = useState(1);
  const [recordsList, setRecordsList] = useState<HobbyRecord[]>([]);

  useEffect(() => {
    setSelectedDate(null);
    setRecordsPage(1);
    setRecordsList([]);
  }, [username]);

  const { data: profile, isLoading, isError } = useQuery<ProfileData>({
    queryKey: ['profile', username],
    queryFn: async () => (await api.get(`/users/${username}`)).data.data,
  });

  const { data: activityData, isLoading: activityLoading } = useQuery<AggregatedActivityResponse>({
    queryKey: ['profile-activity', username, activityYear],
    queryFn: async () =>
      (await api.get(`/users/${username}/activity?year=${activityYear}`)).data.data,
    enabled: Boolean(profile),
  });

  const { data: selectedDateRecordsRes, isLoading: dateRecordsLoading } = useQuery({
    queryKey: ['records', 'profile', username, 'date', selectedDate],
    queryFn: async () =>
      (await api.get(`/records?username=${username}&date=${selectedDate}&per_page=50`)).data,
    enabled: Boolean(profile && selectedDate),
  });

  const { data: recordsRes, isLoading: recordsLoading, isFetching: recordsFetching } = useQuery({
    queryKey: ['records', 'profile', username, recordsPage],
    queryFn: async () =>
      (await api.get(`/records?username=${username}&per_page=10&page=${recordsPage}`)).data,
    enabled: Boolean(profile && (tab === 'overview' || tab === 'records')),
  });

  useEffect(() => {
    if (!recordsRes) return;
    const incoming: HobbyRecord[] = recordsRes.data ?? [];
    if (recordsPage === 1) {
      setRecordsList(incoming);
    } else {
      setRecordsList((prev) => {
        const seen = new Set(prev.map((r) => r.id));
        return [...prev, ...incoming.filter((r) => !seen.has(r.id))];
      });
    }
  }, [recordsRes, recordsPage]);

  const { data: projects = [], isLoading: projectsLoading } = useQuery<Project[]>({
    queryKey: ['projects', 'profile', username],
    queryFn: async () => (await api.get(`/projects?username=${username}`)).data.data,
    enabled: Boolean(profile && (tab === 'overview' || tab === 'projects')),
  });

  const followMutation = useMutation({
    mutationFn: async () => {
      if (profile?.is_following) {
        await api.delete(`/users/${username}/follow`);
      } else {
        await api.post(`/users/${username}/follow`);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profile', username] });
      queryClient.invalidateQueries({ queryKey: ['profile-activity', username] });
    },
  });

  const startMessageMutation = useMutation({
    mutationFn: async () =>
      (await api.post('/inbox/conversations', { recipient_username: username })).data.data,
    onSuccess: (conv) => navigate(`/inbox/${conv.id}`),
  });

  if (isLoading) {
    return (
      <AppShell>
        <p className="py-12 text-center text-sm text-muted">Loading profile…</p>
      </AppShell>
    );
  }

  if (isError || !profile) {
    return (
      <AppShell>
        <div className="border-t border-edge py-12 text-center text-sm text-muted">
          This profile is private or unavailable.
        </div>
      </AppShell>
    );
  }

  const selectedDateRecords: HobbyRecord[] = selectedDateRecordsRes?.data ?? [];
  const selectedDayInfo = selectedDate
    ? activityData?.days.find((d) => d.date === selectedDate) ?? null
    : null;
  const hasNextRecords = Boolean(recordsRes?.meta?.has_next);

  return (
    <AppShell>
      <div className="space-y-8">
        {/* Minimal Editorial Profile Header */}
        <header className="border-b border-edge pb-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4 sm:gap-5">
              <Avatar src={profile.avatar_url} name={profile.full_name} size="xl" />
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted">
                  @{profile.username} · Joined {formatJoinedDate(profile.created_at)}
                </p>
                <h1 className="font-editorial text-3xl font-medium tracking-[-0.03em] text-ink sm:text-4xl">
                  {profile.full_name}
                </h1>
                {profile.bio && (
                  <p className="max-w-xl text-sm leading-relaxed text-ink/90">{profile.bio}</p>
                )}
                <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-medium text-muted">
                  {profile.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="size-3.5" /> {profile.location}
                    </span>
                  )}
                  <span>
                    <strong className="text-ink">{profile.follower_count}</strong> followers
                  </span>
                  <span>
                    <strong className="text-ink">{profile.following_count}</strong> following
                  </span>
                </div>
              </div>
            </div>

            {user && (
              <div className="flex flex-wrap gap-2">
                {profile.is_own ? (
                  <Link to="/settings/profile">
                    <Button variant="outline" size="sm">
                      Edit profile
                    </Button>
                  </Link>
                ) : (
                  <>
                    <Button
                      size="sm"
                      variant={profile.is_following ? 'soft' : 'primary'}
                      onClick={() => followMutation.mutate()}
                    >
                      {profile.is_following ? 'Following' : 'Follow'}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => startMessageMutation.mutate()}
                    >
                      <Mail className="size-4" /> Message
                    </Button>
                  </>
                )}
              </div>
            )}
          </div>
        </header>

        {/* Overall GitHub-Inspired Contribution Graph */}
        <section className="space-y-4">
          <ProgressOverview
            totalRecords={activityData?.total_records ?? 0}
            totalProjects={activityData?.total_projects ?? 0}
            completedProjects={activityData?.completed_projects ?? 0}
            totalSpaces={activityData?.total_spaces ?? profile.spaces.length}
            firstActivityDate={activityData?.first_activity_date ?? null}
            lastActivityDate={activityData?.last_activity_date ?? null}
          />

          <ContributionGraph
            title="Hobby documentation history"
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
            <div className="space-y-4 rounded-xl border border-edge bg-paper p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-editorial text-2xl font-medium text-ink">
                    {formatCalendarDate(selectedDate)}
                  </h2>
                  {selectedDayInfo && selectedDayInfo.spaces.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {selectedDayInfo.spaces.map((s) => (
                        <Link key={s.space_id} to={`/my-hobbies/${s.space_id}`}>
                          <Badge>
                            {s.space_name} ({s.count})
                          </Badge>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
                <Button variant="outline" size="sm" onClick={() => setSelectedDate(null)}>
                  Clear date
                </Button>
              </div>

              {dateRecordsLoading ? (
                <p className="text-sm text-muted">Loading records…</p>
              ) : selectedDateRecords.length === 0 ? (
                <p className="text-sm text-muted">No visible records on this date.</p>
              ) : (
                <div className="space-y-4">
                  {selectedDateRecords.map((r) => (
                    <RecordCard key={r.id} record={r} showAuthor={false} />
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Profile Sections */}
        <Tabs
          tabs={[
            { id: 'overview', label: 'Overview' },
            { id: 'hobbies', label: 'Hobbies', count: profile.spaces.length },
            { id: 'records', label: 'Records' },
            { id: 'projects', label: 'Projects' },
          ]}
          active={tab}
          onChange={(id) => setTab(id as ProfileTab)}
        />

        {tab === 'overview' && (
          <div className="space-y-8">
            {profile.spaces.length > 0 && (
              <section className="space-y-3">
                <h2 className="font-editorial text-2xl font-medium text-ink">Hobby Spaces</h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {profile.spaces.slice(0, 3).map((s) => (
                    <Link
                      key={s.id}
                      to={`/my-hobbies/${s.id}`}
                      className="rounded-xl border border-edge bg-paper p-5 transition-colors hover:bg-wash/40"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-muted">
                        <Badge>{s.visibility}</Badge>
                        <span>{s.record_count} entries</span>
                      </div>
                      <h3 className="mt-2.5 font-editorial text-xl font-medium text-ink">
                        {s.name}
                      </h3>
                      {s.description && (
                        <p className="mt-1 text-sm text-muted line-clamp-2">{s.description}</p>
                      )}
                    </Link>
                  ))}
                </div>
              </section>
            )}

            <section className="space-y-4">
              <h2 className="font-editorial text-2xl font-medium text-ink">Recent Work</h2>
              {recordsLoading && recordsList.length === 0 ? (
                <p className="text-sm text-muted">Loading work…</p>
              ) : recordsList.length === 0 ? (
                <p className="text-sm text-muted">No shared work yet.</p>
              ) : (
                <div className="space-y-4">
                  {recordsList.slice(0, 4).map((r) => (
                    <RecordCard key={r.id} record={r} showAuthor={false} />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {tab === 'hobbies' && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {profile.spaces.length === 0 ? (
              <p className="text-sm text-muted sm:col-span-2 lg:col-span-3">
                No public Hobby Spaces shared.
              </p>
            ) : (
              profile.spaces.map((s) => (
                <Link
                  key={s.id}
                  to={`/my-hobbies/${s.id}`}
                  className="rounded-xl border border-edge bg-paper p-5 transition-colors hover:bg-wash/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge>
                      {s.visibility === 'private' ? (
                        <>
                          <Lock className="size-3" /> Private
                        </>
                      ) : (
                        <>
                          <Globe className="size-3" /> {s.visibility}
                        </>
                      )}
                    </Badge>
                    <span className="text-xs text-muted">{s.record_count} records</span>
                  </div>
                  <h3 className="mt-2.5 font-editorial text-2xl font-medium text-ink">{s.name}</h3>
                  {s.description && (
                    <p className="mt-1 text-sm text-muted line-clamp-2">{s.description}</p>
                  )}
                </Link>
              ))
            )}
          </div>
        )}

        {tab === 'records' && (
          <div className="space-y-4">
            {recordsLoading && recordsList.length === 0 ? (
              <p className="text-sm text-muted">Loading records…</p>
            ) : recordsList.length === 0 ? (
              <p className="text-sm text-muted">No shared records yet.</p>
            ) : (
              <>
                <div className="space-y-4">
                  {recordsList.map((r) => (
                    <RecordCard key={r.id} record={r} showAuthor={false} />
                  ))}
                </div>
                {hasNextRecords && (
                  <div className="flex justify-center pt-2">
                    <Button
                      variant="outline"
                      disabled={recordsFetching}
                      onClick={() => setRecordsPage((p) => p + 1)}
                    >
                      {recordsFetching ? 'Loading…' : 'Load older records'}
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {tab === 'projects' && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projectsLoading ? (
              <p className="text-sm text-muted">Loading projects…</p>
            ) : projects.length === 0 ? (
              <p className="text-sm text-muted sm:col-span-2 lg:col-span-3">
                No shared projects yet.
              </p>
            ) : (
              projects.map((p) => (
                <Link
                  key={p.id}
                  to={`/projects/${p.id}`}
                  className="rounded-xl border border-edge bg-paper p-5 transition-colors hover:bg-wash/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge>
                      <FolderKanban className="size-3" /> {p.hobby_space_name}
                    </Badge>
                    <Badge>{p.status}</Badge>
                  </div>
                  <h3 className="mt-2.5 font-editorial text-xl font-medium text-ink">{p.title}</h3>
                  {p.description && (
                    <p className="mt-1 text-sm text-muted line-clamp-2">{p.description}</p>
                  )}
                  <p className="mt-3 text-xs text-muted">{p.record_count} records</p>
                </Link>
              ))
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
