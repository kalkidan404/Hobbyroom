import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Card } from '../ui/Card';
import { formatCalendarDate } from '../../utils/date';

interface DayCell {
  date: string;
  count: number;
}

interface ContributionGraphProps {
  year: number;
  availableYears: number[];
  onYearChange: (year: number) => void;
  days: DayCell[];
  selectedDate: string | null;
  onSelectDate: (date: string | null) => void;
  title?: string;
  subtitle?: string;
  totalInYear?: number;
  activeDaysInYear?: number;
  isLoading?: boolean;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function getIntensityClass(count: number): string {
  if (count <= 0) return 'bg-heat-0 border-edge/60 hover:border-accent';
  if (count === 1) return 'bg-heat-1 border-heat-1 hover:border-ink';
  if (count === 2) return 'bg-heat-2 border-heat-2 hover:border-ink';
  if (count === 3) return 'bg-heat-3 border-heat-3 hover:border-ink';
  return 'bg-heat-4 border-heat-4 hover:opacity-90';
}

export function ContributionGraph({
  year,
  availableYears,
  onYearChange,
  days,
  selectedDate,
  onSelectDate,
  title = 'Activity over the year',
  subtitle,
  totalInYear,
  activeDaysInYear,
  isLoading = false,
}: ContributionGraphProps) {
  const [hovered, setHovered] = useState<{ date: string; count: number } | null>(null);

  const countByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of days) {
      map.set(d.date, (map.get(d.date) ?? 0) + d.count);
    }
    return map;
  }, [days]);

  const { weeks, monthLabels } = useMemo(() => {
    const jan1 = new Date(Date.UTC(year, 0, 1));
    const dec31 = new Date(Date.UTC(year, 11, 31));
    const startOffset = jan1.getUTCDay(); // 0 (Sun) .. 6 (Sat)

    const gridWeeks: (DayCell | null)[][] = [];
    let currentWeek: (DayCell | null)[] = Array.from({ length: startOffset }, () => null);
    const months: { col: number; label: string }[] = [];
    let lastMonth = -1;

    const cursor = new Date(jan1.getTime());
    while (cursor <= dec31) {
      const iso = toIsoDate(cursor);
      const month = cursor.getUTCMonth();
      if (month !== lastMonth) {
        months.push({ col: gridWeeks.length, label: MONTH_NAMES[month] });
        lastMonth = month;
      }

      currentWeek.push({
        date: iso,
        count: countByDate.get(iso) ?? 0,
      });

      if (currentWeek.length === 7) {
        gridWeeks.push(currentWeek);
        currentWeek = [];
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    if (currentWeek.length > 0) {
      while (currentWeek.length < 7) {
        currentWeek.push(null);
      }
      gridWeeks.push(currentWeek);
    }

    return { weeks: gridWeeks, monthLabels: months };
  }, [year, countByDate]);

  const minYear = availableYears.length > 0 ? Math.min(...availableYears) : year;
  const maxYear = availableYears.length > 0 ? Math.max(...availableYears) : year;
  const computedTotal = totalInYear ?? days.reduce((sum, d) => sum + d.count, 0);
  const computedActiveDays = activeDaysInYear ?? days.filter((d) => d.count > 0).length;

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-editorial text-2xl font-medium tracking-[-0.025em] text-ink">
            {title}
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            {subtitle ??
              `${computedTotal} ${computedTotal === 1 ? 'record' : 'records'} across ${computedActiveDays} ${computedActiveDays === 1 ? 'day' : 'days'} in ${year}`}
          </p>
        </div>

        {/* Year Navigation */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={year <= minYear && availableYears.length <= 1}
            onClick={() => onYearChange(year - 1)}
            aria-label="Previous year"
            className="flex size-8 cursor-pointer items-center justify-center rounded-lg border border-edge bg-wash text-ink transition-colors hover:bg-surface-elevated disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="size-4" />
          </button>
          <span className="min-w-[3.5rem] text-center text-sm font-bold text-ink">{year}</span>
          <button
            type="button"
            disabled={year >= maxYear}
            onClick={() => onYearChange(year + 1)}
            aria-label="Next year"
            className="flex size-8 cursor-pointer items-center justify-center rounded-lg border border-edge bg-wash text-ink transition-colors hover:bg-surface-elevated disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>

      {/* Year pills if multiple years exist */}
      {availableYears.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {availableYears.map((y) => (
            <button
              key={y}
              type="button"
              onClick={() => onYearChange(y)}
              className={`cursor-pointer rounded-full px-2.5 py-0.5 text-xs font-bold transition-colors ${
                y === year
                  ? 'bg-plum text-blossom'
                  : 'border border-edge bg-wash text-muted hover:text-ink'
              }`}
            >
              {y}
            </button>
          ))}
        </div>
      )}

      {/* Heatmap */}
      <div className="mt-4 overflow-x-auto pb-2">
        {isLoading ? (
          <div className="flex h-32 items-center justify-center text-xs text-muted">
            Loading activity calendar…
          </div>
        ) : (
          <div className="inline-block min-w-full">
            {/* Month labels */}
            <div className="mb-1.5 flex pl-8 text-[11px] font-semibold text-muted">
              <div
                className="grid gap-[3px]"
                style={{ gridTemplateColumns: `repeat(${weeks.length}, 13px)` }}
              >
                {weeks.map((_, colIdx) => {
                  const found = monthLabels.find((m) => m.col === colIdx);
                  return (
                    <span key={colIdx} className="whitespace-nowrap">
                      {found ? found.label : ''}
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="flex items-start gap-2">
              {/* Weekday labels */}
              <div className="grid grid-rows-7 gap-[3px] pr-1 text-[10px] font-semibold text-muted">
                <span className="h-[13px] leading-[13px]" />
                <span className="h-[13px] leading-[13px]">Mon</span>
                <span className="h-[13px] leading-[13px]" />
                <span className="h-[13px] leading-[13px]">Wed</span>
                <span className="h-[13px] leading-[13px]" />
                <span className="h-[13px] leading-[13px]">Fri</span>
                <span className="h-[13px] leading-[13px]" />
              </div>

              {/* Calendar cells */}
              <div
                className="grid gap-[3px]"
                style={{ gridTemplateColumns: `repeat(${weeks.length}, 13px)` }}
              >
                {weeks.map((week, wIdx) => (
                  <div key={wIdx} className="grid grid-rows-7 gap-[3px]">
                    {week.map((cell, dIdx) => {
                      if (!cell) {
                        return <div key={dIdx} className="size-[13px]" />;
                      }
                      const isSelected = selectedDate === cell.date;
                      const label = `${formatCalendarDate(cell.date)}: ${cell.count} ${cell.count === 1 ? 'record' : 'records'}`;
                      return (
                        <button
                          key={cell.date}
                          type="button"
                          title={label}
                          aria-label={label}
                          onMouseEnter={() => setHovered(cell)}
                          onMouseLeave={() => setHovered(null)}
                          onFocus={() => setHovered(cell)}
                          onBlur={() => setHovered(null)}
                          onClick={() => onSelectDate(isSelected ? null : cell.date)}
                          className={`size-[13px] cursor-pointer rounded-[3px] border transition-all ${getIntensityClass(
                            cell.count,
                          )} ${isSelected ? 'ring-2 ring-accent ring-offset-1 ring-offset-paper' : ''}`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer: Hover tooltip + Selected date + Legend */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-edge pt-3 text-xs text-muted">
        <div className="min-h-5">
          {hovered ? (
            <span className="font-semibold text-ink">
              {formatCalendarDate(hovered.date)} —{' '}
              {hovered.count === 0
                ? 'No documented records'
                : `${hovered.count} ${hovered.count === 1 ? 'record' : 'records'}`}
            </span>
          ) : selectedDate ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
              Showing activity for {formatCalendarDate(selectedDate)}
              <button
                type="button"
                onClick={() => onSelectDate(null)}
                className="inline-flex cursor-pointer items-center rounded-full bg-wash px-1.5 py-0.5 text-[11px] text-muted hover:text-ink"
              >
                <X className="mr-0.5 size-3" /> Clear
              </button>
            </span>
          ) : (
            <span>Click any date to inspect its documented records.</span>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-[11px]">
          <span>Less</span>
          <span className="size-[11px] rounded-[2px] border border-edge/60 bg-heat-0" />
          <span className="size-[11px] rounded-[2px] bg-heat-1" />
          <span className="size-[11px] rounded-[2px] bg-heat-2" />
          <span className="size-[11px] rounded-[2px] bg-heat-3" />
          <span className="size-[11px] rounded-[2px] bg-heat-4" />
          <span>More</span>
        </div>
      </div>
    </Card>
  );
}
