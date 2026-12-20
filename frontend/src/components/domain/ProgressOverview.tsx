import { Card } from '../ui/Card';
import { formatCalendarDate } from '../../utils/date';

interface ProgressOverviewProps {
  totalRecords: number;
  totalProjects: number;
  completedProjects: number;
  startedAt?: string | null;
  totalSpaces?: number;
  firstActivityDate: string | null;
  lastActivityDate: string | null;
}

export function ProgressOverview({
  totalRecords,
  totalProjects,
  completedProjects,
  startedAt,
  totalSpaces,
  firstActivityDate,
  lastActivityDate,
}: ProgressOverviewProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Card className="p-4 sm:p-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
          Documented Records
        </p>
        <p className="mt-1.5 font-editorial text-3xl font-medium text-ink">
          {totalRecords}
        </p>
        <p className="mt-1 text-xs text-muted">
          Notes, photos, experiments, and sessions saved.
        </p>
      </Card>

      <Card className="p-4 sm:p-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
          Projects
        </p>
        <p className="mt-1.5 font-editorial text-3xl font-medium text-ink">
          {totalProjects}
        </p>
        <p className="mt-1 text-xs text-muted">
          {completedProjects > 0
            ? `${completedProjects} completed`
            : 'Optional collections of related records.'}
        </p>
      </Card>

      <Card className="p-4 sm:p-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
          {typeof totalSpaces === 'number' ? 'Hobby Spaces' : 'Started Hobby'}
        </p>
        <p className="mt-1.5 font-editorial text-2xl font-medium text-ink sm:text-3xl">
          {typeof totalSpaces === 'number'
            ? totalSpaces
            : startedAt
              ? formatCalendarDate(startedAt)
              : '—'}
        </p>
        <p className="mt-1 text-xs text-muted">
          {typeof totalSpaces === 'number'
            ? 'Dedicated journals for your interests.'
            : firstActivityDate
              ? `First entry ${formatCalendarDate(firstActivityDate)}`
              : 'No entries logged yet.'}
        </p>
      </Card>

      <Card className="p-4 sm:p-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
          Most Recent Activity
        </p>
        <p className="mt-1.5 font-editorial text-2xl font-medium text-ink sm:text-3xl">
          {lastActivityDate ? formatCalendarDate(lastActivityDate) : '—'}
        </p>
        <p className="mt-1 text-xs text-muted">
          {firstActivityDate
            ? `Journey since ${formatCalendarDate(firstActivityDate)}`
            : 'Add your first record whenever ready.'}
        </p>
      </Card>
    </div>
  );
}
