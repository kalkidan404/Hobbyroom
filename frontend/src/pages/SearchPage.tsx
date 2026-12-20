import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FolderKanban, Search as SearchIcon, SlidersHorizontal, X } from 'lucide-react';
import { AppShell } from '../layouts/AppShell';
import { Avatar } from '../components/ui/Avatar';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Input, Select } from '../components/ui/Input';
import { RecordCard } from '../components/domain/RecordCard';
import { CommunityCard } from '../components/domain/CommunityCard';
import { api } from '../services/api';
import type {
  Category,
  Community,
  Hobby,
  HobbyRecord,
  HobbySpace,
  Project,
  UserSummary,
} from '../types';

type ResultType = 'all' | 'records' | 'spaces' | 'projects' | 'hobbies' | 'people' | 'communities';

interface SearchResponse {
  hobbies: Hobby[];
  spaces: HobbySpace[];
  records: HobbyRecord[];
  projects: Project[];
  people: UserSummary[];
  communities: Community[];
}

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [q, setQ] = useState(searchParams.get('q') || '');
  const [typeFilter, setTypeFilter] = useState<ResultType>(
    (searchParams.get('type') as ResultType) || 'all',
  );
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [hobby, setHobby] = useState(searchParams.get('hobby') || '');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    const nextParams = new URLSearchParams();
    if (q.trim()) nextParams.set('q', q.trim());
    if (typeFilter !== 'all') nextParams.set('type', typeFilter);
    if (category) nextParams.set('category', category);
    if (hobby) nextParams.set('hobby', hobby);
    setSearchParams(nextParams, { replace: true });
  }, [q, typeFilter, category, hobby, setSearchParams]);

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ['categories'],
    queryFn: async () => (await api.get('/categories')).data.data,
  });

  const { data: hobbiesList = [] } = useQuery<Hobby[]>({
    queryKey: ['hobbies', category],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (category) params.set('category', category);
      return (await api.get(`/hobbies?${params.toString()}`)).data.data;
    },
  });

  const hasQuery = Boolean(q.trim() || category || hobby);

  const { data: searchRes, isLoading } = useQuery<SearchResponse>({
    queryKey: ['search', q.trim(), category, hobby],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: '15' });
      if (q.trim()) params.set('q', q.trim());
      if (category) params.set('category', category);
      if (hobby) params.set('hobby', hobby);
      return (await api.get(`/search?${params.toString()}`)).data.data;
    },
    enabled: hasQuery,
  });

  const showSection = (section: Exclude<ResultType, 'all'>) =>
    typeFilter === 'all' || typeFilter === section;

  const filterControls = (
    <div className="space-y-5">
      <div>
        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
          Result type
        </label>
        <div className="flex flex-wrap gap-1.5 lg:flex-col lg:gap-1">
          {(
            [
              { id: 'all', label: 'All results' },
              { id: 'records', label: 'Records & tags' },
              { id: 'spaces', label: 'Hobby Spaces' },
              { id: 'projects', label: 'Projects' },
              { id: 'hobbies', label: 'Hobbies' },
              { id: 'people', label: 'Creators' },
              { id: 'communities', label: 'Communities' },
            ] as { id: ResultType; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTypeFilter(item.id)}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-left text-xs font-semibold transition-colors ${
                typeFilter === item.id
                  ? 'bg-plum text-blossom'
                  : 'text-muted hover:bg-wash hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
          Category
        </label>
        <Select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setHobby('');
          }}
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name}
            </option>
          ))}
        </Select>
      </div>

      <div>
        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
          Hobby
        </label>
        <Select value={hobby} onChange={(e) => setHobby(e.target.value)}>
          <option value="">All hobbies</option>
          {hobbiesList.map((h) => (
            <option key={h.id} value={h.slug}>
              {h.name}
            </option>
          ))}
        </Select>
      </div>

      {(q || category || hobby || typeFilter !== 'all') && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setQ('');
            setCategory('');
            setHobby('');
            setTypeFilter('all');
          }}
        >
          <X className="size-3.5" /> Reset filters
        </Button>
      )}
    </div>
  );

  const totalMatches = searchRes
    ? (showSection('records') ? searchRes.records.length : 0) +
      (showSection('spaces') ? searchRes.spaces.length : 0) +
      (showSection('projects') ? searchRes.projects.length : 0) +
      (showSection('hobbies') ? searchRes.hobbies.length : 0) +
      (showSection('people') ? searchRes.people.length : 0) +
      (showSection('communities') ? searchRes.communities.length : 0)
    : 0;

  return (
    <AppShell>
      <div className="space-y-8">
        <header className="border-b border-edge pb-6">
          <h1 className="font-editorial text-4xl font-medium tracking-[-0.035em] text-ink sm:text-5xl">
            Search<span className="text-accent">.</span>
          </h1>
          <p className="mt-2 text-sm text-muted">
            Find hobbies, creators, communities, projects, records, and tags.
          </p>

          <div className="mt-5 flex items-center gap-2">
            <div className="relative flex-1">
              <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <Input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by keyword, hobby, @username, or #tag…"
                className="pl-10"
              />
            </div>
            <Button
              variant="outline"
              className="lg:hidden"
              onClick={() => setMobileFiltersOpen((v) => !v)}
            >
              <SlidersHorizontal className="size-4" /> Filters
            </Button>
          </div>

          {mobileFiltersOpen && (
            <div className="mt-4 rounded-xl border border-edge bg-paper p-4 lg:hidden">
              {filterControls}
            </div>
          )}
        </header>

        <div className="grid gap-8 lg:grid-cols-[240px_minmax(0,1fr)]">
          {/* Desktop Filter Sidebar */}
          <aside className="hidden lg:block">{filterControls}</aside>

          {/* Search Results */}
          <div className="min-w-0 space-y-10">
            {!hasQuery ? (
              <div className="space-y-6">
                <div>
                  <h2 className="font-editorial text-2xl font-medium text-ink">
                    Browse by category
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    Select a category or enter a search term to explore public work and communities.
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.slug)}
                      className="cursor-pointer rounded-xl border border-edge bg-paper p-4 text-left transition-colors hover:bg-wash"
                    >
                      <p className="font-editorial text-xl font-medium text-ink">{cat.name}</p>
                      <p className="mt-1 text-xs text-muted line-clamp-2">{cat.description}</p>
                    </button>
                  ))}
                </div>
              </div>
            ) : isLoading ? (
              <p className="py-12 text-center text-sm text-muted">Searching…</p>
            ) : totalMatches === 0 ? (
              <div className="py-12 text-center text-sm text-muted">
                No results matched your search. Try another keyword or clear a filter.
              </div>
            ) : (
              <>
                {showSection('records') && searchRes && searchRes.records.length > 0 && (
                  <section className="space-y-4">
                    <h2 className="font-editorial text-2xl font-medium text-ink">Records</h2>
                    <div className="space-y-4">
                      {searchRes.records.map((r) => (
                        <RecordCard key={r.id} record={r} />
                      ))}
                    </div>
                  </section>
                )}

                {showSection('spaces') && searchRes && searchRes.spaces.length > 0 && (
                  <section className="space-y-4">
                    <h2 className="font-editorial text-2xl font-medium text-ink">Hobby Spaces</h2>
                    <div className="divide-y divide-edge border-y border-edge">
                      {searchRes.spaces.map((s) => (
                        <Link
                          key={s.id}
                          to={`/my-hobbies/${s.id}`}
                          className="flex items-center justify-between gap-4 py-4 hover:bg-wash/40 px-2"
                        >
                          <div>
                            <p className="font-editorial text-xl font-medium text-ink">{s.name}</p>
                            {s.description && (
                              <p className="mt-0.5 text-sm text-muted line-clamp-1">
                                {s.description}
                              </p>
                            )}
                          </div>
                          <span className="shrink-0 text-xs font-medium text-muted">
                            {s.record_count} entries
                          </span>
                        </Link>
                      ))}
                    </div>
                  </section>
                )}

                {showSection('projects') && searchRes && searchRes.projects.length > 0 && (
                  <section className="space-y-4">
                    <h2 className="font-editorial text-2xl font-medium text-ink">Projects</h2>
                    <div className="divide-y divide-edge border-y border-edge">
                      {searchRes.projects.map((p) => (
                        <Link
                          key={p.id}
                          to={`/projects/${p.id}`}
                          className="flex items-center justify-between gap-4 py-4 hover:bg-wash/40 px-2"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <FolderKanban className="size-4 text-muted" />
                              <p className="font-editorial text-xl font-medium text-ink">
                                {p.title}
                              </p>
                            </div>
                            {p.description && (
                              <p className="mt-0.5 text-sm text-muted line-clamp-1">
                                {p.description}
                              </p>
                            )}
                          </div>
                          <Badge>{p.status}</Badge>
                        </Link>
                      ))}
                    </div>
                  </section>
                )}

                {showSection('people') && searchRes && searchRes.people.length > 0 && (
                  <section className="space-y-4">
                    <h2 className="font-editorial text-2xl font-medium text-ink">Creators</h2>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {searchRes.people.map((u) => (
                        <Link
                          key={u.id}
                          to={`/profile/${u.username}`}
                          className="flex items-center gap-3 rounded-xl border border-edge bg-paper p-4 hover:bg-wash"
                        >
                          <Avatar src={u.avatar_url} name={u.full_name} />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-ink">{u.full_name}</p>
                            <p className="truncate text-xs text-muted">@{u.username}</p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </section>
                )}

                {showSection('hobbies') && searchRes && searchRes.hobbies.length > 0 && (
                  <section className="space-y-4">
                    <h2 className="font-editorial text-2xl font-medium text-ink">Hobbies</h2>
                    <div className="flex flex-wrap gap-2">
                      {searchRes.hobbies.map((h) => (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => setHobby(h.slug)}
                          className="cursor-pointer rounded-full border border-edge bg-paper px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-wash"
                        >
                          {h.name}
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {showSection('communities') && searchRes && searchRes.communities.length > 0 && (
                  <section className="space-y-4">
                    <h2 className="font-editorial text-2xl font-medium text-ink">Communities</h2>
                    <div className="grid gap-4 sm:grid-cols-2">
                      {searchRes.communities.map((c) => (
                        <CommunityCard key={c.id} community={c} />
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
