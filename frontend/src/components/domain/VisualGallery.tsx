import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Columns2, Image as ImageIcon, Lock, X } from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Input, Select } from '../ui/Input';
import { EmptyState } from '../ui/EmptyState';
import { Modal } from '../ui/Modal';
import { api } from '../../services/api';
import { formatCalendarDate } from '../../utils/date';
import type { HobbyRecord, Project } from '../../types';

interface VisualGalleryProps {
  spaceId: number;
  projects: Project[];
}

export function VisualGallery({ spaceId, projects }: VisualGalleryProps) {
  const [projectId, setProjectId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [page, setPage] = useState(1);
  const [records, setRecords] = useState<HobbyRecord[]>([]);

  const [compareMode, setCompareMode] = useState(false);
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);

  useEffect(() => {
    setPage(1);
    setRecords([]);
  }, [spaceId, projectId, dateFrom, dateTo, sort]);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['records', 'gallery', spaceId, projectId, dateFrom, dateTo, sort, page],
    queryFn: async () => {
      const params = new URLSearchParams({
        space_id: String(spaceId),
        has_media: 'image',
        sort,
        page: String(page),
        per_page: '18',
      });
      if (projectId) params.set('project_id', projectId);
      if (dateFrom) params.set('date_from', dateFrom);
      if (dateTo) params.set('date_to', dateTo);
      return (await api.get(`/records?${params.toString()}`)).data;
    },
  });

  useEffect(() => {
    if (!data) return;
    const incoming: HobbyRecord[] = data.data ?? [];
    if (page === 1) {
      setRecords(incoming);
    } else {
      setRecords((prev) => {
        const seen = new Set(prev.map((r) => r.id));
        return [...prev, ...incoming.filter((r) => !seen.has(r.id))];
      });
    }
  }, [data, page]);

  const toggleCompare = (id: number) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  };

  const comparedRecords = compareIds
    .map((id) => records.find((r) => r.id === id))
    .filter((r): r is HobbyRecord => Boolean(r))
    .sort((a, b) => (a.activity_date || '').localeCompare(b.activity_date || ''));

  const hasNext = Boolean(data?.meta?.has_next);

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-44">
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
                Project
              </label>
              <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                <option value="">All projects</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </Select>
            </div>

            <div className="w-36">
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
                From
              </label>
              <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            </div>

            <div className="w-36">
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
                To
              </label>
              <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </div>

            <div className="w-36">
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
                Order
              </label>
              <Select
                value={sort}
                onChange={(e) => setSort(e.target.value as 'newest' | 'oldest')}
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
              </Select>
            </div>
          </div>

          {records.length >= 2 && (
            <div className="flex items-center gap-2">
              {compareMode && compareIds.length === 2 && (
                <Button variant="primary" size="sm" onClick={() => setCompareModalOpen(true)}>
                  Compare selected (2)
                </Button>
              )}
              <Button
                variant={compareMode ? 'soft' : 'outline'}
                size="sm"
                onClick={() => {
                  setCompareMode((v) => !v);
                  setCompareIds([]);
                }}
              >
                {compareMode ? (
                  <>
                    <X className="size-3.5" /> Cancel compare
                  </>
                ) : (
                  <>
                    <Columns2 className="size-3.5" /> Compare two
                  </>
                )}
              </Button>
            </div>
          )}
        </div>
        {compareMode && (
          <p className="mt-2.5 text-xs font-semibold text-muted">
            Select any two creations below ({compareIds.length}/2 selected) to view them side by side.
          </p>
        )}
      </Card>

      {isLoading && records.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted">Loading visual gallery…</Card>
      ) : records.length === 0 ? (
        <EmptyState
          icon={<ImageIcon className="size-6" />}
          title="No photo records yet"
          description="Records with photos appear here as a visual archive. Text-only notes and reflections are always just as welcome in your Timeline."
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {records.map((r) => {
              const firstImage = r.media.find((m) => m.media_type === 'image') ?? r.media[0];
              if (!firstImage) return null;
              const selected = compareIds.includes(r.id);

              const content = (
                <Card
                  className={`group overflow-hidden transition-all ${
                    selected ? 'ring-2 ring-accent' : ''
                  }`}
                >
                  <div className="relative aspect-[4/3] overflow-hidden bg-wash">
                    <img
                      src={firstImage.url}
                      alt={r.title || 'Hobby creation'}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    {r.visibility === 'private' && (
                      <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-night/80 px-2 py-0.5 text-[11px] font-bold text-blossom">
                        <Lock className="size-3" /> Private
                      </span>
                    )}
                    {compareMode && (
                      <span
                        className={`absolute left-2.5 top-2.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          selected
                            ? 'bg-accent text-on-action'
                            : 'bg-paper/90 text-ink'
                        }`}
                      >
                        {selected ? 'Selected' : 'Select'}
                      </span>
                    )}
                  </div>
                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2 text-xs font-bold text-muted">
                      <span>{r.activity_date ? formatCalendarDate(r.activity_date) : ''}</span>
                      {r.project_title && <Badge>{r.project_title}</Badge>}
                    </div>
                    <h3 className="mt-1.5 font-editorial text-xl font-medium text-ink line-clamp-1">
                      {r.title || 'Untitled creation'}
                    </h3>
                  </div>
                </Card>
              );

              if (compareMode) {
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => toggleCompare(r.id)}
                    className="cursor-pointer text-left"
                  >
                    {content}
                  </button>
                );
              }

              return (
                <Link key={r.id} to={`/records/${r.id}`} className="block no-underline">
                  {content}
                </Link>
              );
            })}
          </div>

          {hasNext && (
            <div className="flex justify-center pt-2">
              <Button
                variant="outline"
                disabled={isFetching}
                onClick={() => setPage((p) => p + 1)}
              >
                {isFetching ? 'Loading more…' : 'Load more creations'}
              </Button>
            </div>
          )}
        </>
      )}

      <Modal
        open={compareModalOpen && comparedRecords.length === 2}
        onClose={() => setCompareModalOpen(false)}
        title="Side-by-side comparison"
        maxWidth="max-w-4xl"
      >
        <div className="grid gap-5 sm:grid-cols-2">
          {comparedRecords.map((rec, idx) => {
            const img = rec.media.find((m) => m.media_type === 'image') ?? rec.media[0];
            return (
              <div key={rec.id} className="space-y-3 rounded-2xl border border-edge bg-wash/40 p-4">
                <div className="flex items-center justify-between text-xs font-bold text-muted">
                  <span>{idx === 0 ? 'Earlier' : 'Later'}</span>
                  <span>{rec.activity_date ? formatCalendarDate(rec.activity_date) : ''}</span>
                </div>
                {img && (
                  <img
                    src={img.url}
                    alt={rec.title || 'Comparison'}
                    className="h-64 w-full rounded-xl object-cover"
                  />
                )}
                <div>
                  <Link
                    to={`/records/${rec.id}`}
                    className="font-editorial text-xl font-medium text-ink hover:underline"
                  >
                    {rec.title || 'Untitled creation'}
                  </Link>
                  {rec.notes && (
                    <p className="mt-1.5 whitespace-pre-line text-sm text-muted">{rec.notes}</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Modal>
    </div>
  );
}
