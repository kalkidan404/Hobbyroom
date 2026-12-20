import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ContributionGraph } from '../components/domain/ContributionGraph';
import { ProgressOverview } from '../components/domain/ProgressOverview';
import { formatCalendarDate } from '../utils/date';

describe('Progress Tracking UI Components', () => {
  it('formats YYYY-MM-DD calendar dates without UTC day shift', () => {
    expect(formatCalendarDate('2026-05-12')).toBe('May 12, 2026');
    expect(formatCalendarDate('2024-01-01')).toBe('Jan 1, 2024');
  });

  it('renders ContributionGraph with legend, year navigation, and clickable date cells', () => {
    const onYearChange = vi.fn();
    const onSelectDate = vi.fn();

    render(
      <ContributionGraph
        year={2026}
        availableYears={[2026, 2024]}
        onYearChange={onYearChange}
        days={[
          { date: '2026-05-12', count: 2 },
          { date: '2026-05-14', count: 1 },
        ]}
        selectedDate={null}
        onSelectDate={onSelectDate}
        totalInYear={3}
        activeDaysInYear={2}
      />,
    );

    expect(screen.getByText('3 records across 2 days in 2026')).toBeInTheDocument();
    expect(screen.getByText('Less')).toBeInTheDocument();
    expect(screen.getByText('More')).toBeInTheDocument();

    const cell = screen.getByLabelText('May 12, 2026: 2 records');
    fireEvent.click(cell);
    expect(onSelectDate).toHaveBeenCalledWith('2026-05-12');

    const prevYearPill = screen.getByRole('button', { name: '2024' });
    fireEvent.click(prevYearPill);
    expect(onYearChange).toHaveBeenCalledWith(2024);
  });

  it('renders ProgressOverview with factual metrics and empty-state dashes', () => {
    render(
      <ProgressOverview
        totalRecords={0}
        totalProjects={0}
        completedProjects={0}
        startedAt="2026-01-10"
        firstActivityDate={null}
        lastActivityDate={null}
      />,
    );

    expect(screen.getByText('Documented Records')).toBeInTheDocument();
    expect(screen.getByText('Jan 10, 2026')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });
});
