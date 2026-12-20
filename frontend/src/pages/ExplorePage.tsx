import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Compass, FolderKanban, Globe } from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Tabs } from '../components/ui/Tabs';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { CommunityCard } from '../components/domain/CommunityCard';
import { RecordCard } from '../components/domain/RecordCard';
import { EmptyState } from '../components/ui/EmptyState';
import { api } from '../services/api';
import type { Category, Community, HobbyRecord, HobbySpace, Project } from '../types';

export function ExplorePage() {
  const { category: routeCategory, hobby: routeHobby } = useParams();
  const [searchParams] = useSearchParams();
  const [selectedCat, setSelectedCat] = useState(routeCategory || '');
  const [tab, setTab] = useState<'records' | 'spaces' | 'projects' | 'communities'>(() => {
    const t = searchParams.get('tab');
    if (t === 'spaces' || t === 'projects' || t === 'communities') return t;
    return routeCategory || routeHobby ? 'communities' : 'records';
  });
  const [q, setQ] = useState(searchParams.get('q') || '');

  useEffect(() => {
    const nextQ = searchParams.get('q');
    if (nextQ !== null) setQ(nextQ);
    const nextTab = searchParams.get('tab');
    if (
      nextTab === 'records' ||
      nextTab === 'spaces' ||
      nextTab === 'projects' ||
      nextTab === 'communities'
    ) {
      setTab(nextTab);
    }
  }, [searchParams]);

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ['categories'],
    queryFn: async () => (await api.get('/categories')).data.data,
  });

  const { data: publicRecordsRes } = useQuery({
    queryKey: ['public-records-explore', q],
    queryFn: async () => {
      const params = new URLSearchParams({ scope: 'public', per_page: '12' });
      if (q) params.set('q', q);
      return (await api.get(`/records?${params.toString()}`)).data;
    },
    enabled: tab === 'records',
  });

  const { data: publicSpacesRes } = useQuery({
    queryKey: ['public-spaces', q],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      return (await api.get(`/spaces/public?${params.toString()}`)).data;
    },
    enabled: tab === 'spaces',
  });

  const { data: publicProjects = [] } = useQuery<Project[]>({
    queryKey: ['public-projects'],
    queryFn: async () => (await api.get('/projects?scope=public')).data.data,
    enabled: tab === 'projects',
  });

  const { data: communities = [] } = useQuery<Community[]>({
    queryKey: ['communities', selectedCat, routeHobby, q],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (selectedCat) params.set('category', selectedCat);
      if (routeHobby) params.set('hobby', routeHobby);
      if (q) params.set('q', q);
      return (await api.get(`/communities?${params.toString()}`)).data.data;
    },
    enabled: tab === 'communities',
  });

  const publicRecords: HobbyRecord[] = publicRecordsRes?.data ?? [];
  const publicSpaces: HobbySpace[] = publicSpacesRes?.data ?? [];

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[12px] font-bold uppercase tracking-[0.15em] text-muted">
              Discovery
            </p>
            <h1 className="mt-1 font-editorial text-4xl font-medium tracking-[-0.035em] text-ink sm:text-5xl">
              {routeHobby ? `Hobby: ${routeHobby}` : 'Explore public hobbies & work.'}
            </h1>
          </div>
          <Link to="/discover">
            <Button variant="outline">Discover creators</Button>
          </Link>
        </div>

        <Tabs
          tabs={[
            { id: 'records', label: 'Public Records' },
            { id: 'spaces', label: 'Hobby Spaces' },
            { id: 'projects', label: 'Projects' },
            { id: 'communities', label: 'Communities' },
          ]}
          active={tab}
          onChange={(id) => setTab(id as 'records' | 'spaces' | 'projects' | 'communities')}
        />

        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search custom hobbies, records, spaces, or communities…"
        />

        {tab === 'communities' && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCat('')}
              className={`min-h-10 cursor-pointer rounded-full border px-4 text-xs font-bold transition-colors ${
                selectedCat === ''
                  ? 'border-plum bg-plum text-blossom'
                  : 'border-edge bg-paper text-ink hover:bg-wash'
              }`}
            >
              All categories
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCat(cat.slug)}
                className={`min-h-10 cursor-pointer rounded-full border px-4 text-xs font-bold transition-colors ${
                  selectedCat === cat.slug
                    ? 'border-plum bg-plum text-blossom'
                    : 'border-edge bg-paper text-ink hover:bg-wash'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        )}

        {tab === 'records' &&
          (publicRecords.length === 0 ? (
            <EmptyState
              icon={<Compass className="size-6" />}
              title="No public records matched"
              description="Try another search keyword."
            />
          ) : (
            <div className="space-y-4">
              {publicRecords.map((r) => (
                <RecordCard key={r.id} record={r} />
              ))}
            </div>
          ))}

        {tab === 'spaces' && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {publicSpaces.map((space) => (
              <Card key={space.id} className="flex flex-col p-5">
                <div className="flex items-center justify-between">
                  <Badge>
                    <Globe className="size-3" /> Public Space
                  </Badge>
                  <span className="text-xs font-bold text-muted">{space.record_count} records</span>
                </div>
                <Link to={`/my-hobbies/${space.id}`} className="mt-2.5 block">
                  <h3 className="font-editorial text-2xl font-medium text-ink hover:underline">
                    {space.name}
                  </h3>
                </Link>
                <p className="mt-1.5 flex-1 text-sm text-muted">{space.description}</p>
                {space.owner && (
                  <Link
                    to={`/profile/${space.owner.username}`}
                    className="mt-3 text-xs font-bold text-ink hover:underline"
                  >
                    by {space.owner.full_name}
                  </Link>
                )}
              </Card>
            ))}
          </div>
        )}

        {tab === 'projects' && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {publicProjects.map((p) => (
              <Card key={p.id} className="p-5">
                <Badge>
                  <FolderKanban className="size-3" /> {p.hobby_space_name}
                </Badge>
                <Link to={`/projects/${p.id}`} className="mt-2.5 block">
                  <h3 className="font-editorial text-2xl font-medium text-ink hover:underline">
                    {p.title}
                  </h3>
                </Link>
                <p className="mt-1.5 text-sm text-muted">{p.description}</p>
                <p className="mt-3 text-xs font-bold text-muted">{p.record_count} records</p>
              </Card>
            ))}
          </div>
        )}

        {tab === 'communities' && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {communities.map((comm) => (
              <CommunityCard key={comm.id} community={comm} />
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
