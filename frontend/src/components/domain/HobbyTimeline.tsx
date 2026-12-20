import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownUp, Calendar, Plus, SlidersHorizontal } from 'lucide-react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Input, Select } from '../ui/Input';
import { EmptyState } from '../ui/EmptyState';
import { RecordCard } from './RecordCard';
import { api } from '../../services/api';
import { formatCalendarDate } from '../../utils/date';
import type { HobbyRecord } from '../../types';

interface HobbyTimelineProps {
  spaceId: number;
  isOwner: boolean;
  selectedDate: string | null;
  onClearSelectedDate: () => void;
  onAddRecord: () => void;
}

export function HobbyTimeline({
  spaceId,
  isOwner,
  selectedDate,
  onClearSelectedDate,
  onAddRecord,
}: HobbyTimelineProps) {
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [recordType, setRecordType] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [records, setRecords] = useState<HobbyRecord[]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Reset to page 1 when filters or sort change
  useEffect(() => {
    setPage(1);
    setRecords([]);
  }, [spaceId, sort, recordType, tagFilter, dateFrom, dateTo, selectedDate]);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: [
      'records',
      'timeline',
      spaceId,
      sort,
      recordType,
      tagFilter,
      dateFrom,
      dateTo,
      selectedDate,
      page,
    ],
    queryFn: async () => {
      const params = new URLSearchParams({
        space_id: String(spaceId),
        sort,
        page: String(page),
        per_page: '12',
      });
      if (recordType) params.set('record_type', recordType);
      if (tagFilter.trim()) params.set('tag', tagFilter.trim());
      if (selectedDate) {
        params.set('date', selectedDate);
      } else {
        if (dateFrom) params.set('date_from', dateFrom);
        if (dateTo) params.set('date_to', dateTo);
      }
      return (await api.get(`/records?${params.toString()}`)).data;
    },
  });

  useEffect(() => {
    const incoming: HobbyRecord[] = data?.data ?? [];
    if (!data) return;
    if (page === 1) {
      setRecords(incoming);
    } else {
      setRecords((prev) => {
        const seen = new Set(prev.map((r) => r.id));
        return [...prev, ...incoming.filter((r) => !seen.has(r.id))];
      });
    }
  }, [data, page]);

  const hasNext = Boolean(data?.meta?.has_next);
  const total = data?.meta?.total ?? records.length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-muted">
            {total} {total === 1 ? 'entry' : 'entries'}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSort((s) => (s === 'newest' ? 'oldest' : 'newest'))}
          >
            <ArrowDownUp className="size-3.5" />
            {sort === 'newest' ? 'Newest first' : 'Oldest first'}
          </Button>
          <Button
            variant={filtersOpen ? 'soft' : 'outline'}
            size="sm"
            onClick={() => setFiltersOpen((v) => !v)}
          >
            <SlidersHorizontal className="size-3.5" /> Filter
          </Button>
        </div>

        {isOwner && (
          <Button variant="primary" size="sm" onClick={onAddRecord}>
            <Plus className="size-4" /> Add record
          </Button>
        )}
      </div>

      {filtersOpen && (
        <Card className="p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[140px] flex-1">
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
                Tag
              </label>
              <Input
                value={tagFilter}
                onChange={(e) => setTagFilter(e.target.value)}
                placeholder="Filter by tag…"
              />
            </div>

            <div className="w-36">
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
                Type
              </label>
              <Select value={recordType} onChange={(e) => setRecordType(e.target.value)}>
                <option value="">All types</option>
                <option value="practice">Practice</option>
                <option value="creation">Creation</option>
                <option value="experiment">Experiment</option>
                <option value="reflection">Reflection</option>
                <option value="discovery">Discovery</option>
              </Select>
            </div>

            <div className="w-36">
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
                From
              </label>
              <Input
                type="date"
                value={dateFrom}
                disabled={Boolean(selectedDate)}
                onChange={(e) => setDateFrom(e.target.value)}
              />
            </div>

            <div className="w-36">
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
                To
              </label>
              <Input
                type="date"
                value={dateTo}
                disabled={Boolean(selectedDate)}
                onChange={(e) => setDateTo(e.target.value)}
              />
            </div>
          </div>
        </Card>
      )}

      {selectedDate && (
        <div className="flex items-center justify-between rounded-xl border border-edge bg-wash px-3.5 py-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-bold text-ink">
            <Calendar className="size-3.5" />
            Showing entries from {formatCalendarDate(selectedDate)}
          </span>
          <button
            type="button"
            onClick={onClearSelectedDate}
            className="cursor-pointer font-bold text-muted hover:text-ink"
          >
            Show all dates
          </button>
        </div>
      )}

      {isLoading && records.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted">Loading timeline…</Card>
      ) : records.length === 0 ? (
        <EmptyState
          title="No matching records"
          description={
            selectedDate || tagFilter || recordType || dateFrom || dateTo
              ? 'Try clearing one of your filters to see more of your journey.'
              : 'Document a practice session, an experiment, or a finished piece.'
          }
          action={
            isOwner && !selectedDate ? (
              <Button variant="primary" onClick={onAddRecord}>
                Add first record
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {records.map((r) => (
            <RecordCard key={r.id} record={r} showAuthor={false} />
          ))}

          {hasNext && (
            <div className="flex justify-center pt-2">
              <Button
                variant="outline"
                disabled={isFetching}
                onClick={() => setPage((p) => p + 1)}
              >
                {isFetching ? 'Loading more…' : 'Load older records'}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
