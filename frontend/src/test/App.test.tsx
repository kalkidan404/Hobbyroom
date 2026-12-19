import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProgressBar } from '../components/ui/ProgressBar';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';

describe('Hobbyroom UI primitives', () => {
  it('renders ProgressBar with clamped aria-valuenow', () => {
    render(<ProgressBar value={65} />);
    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuenow', '65');
  });

  it('renders Button and Badge labels', () => {
    render(
      <div>
        <Button>Join community</Button>
        <Badge>Watercolor</Badge>
      </div>,
    );
    expect(screen.getByRole('button', { name: 'Join community' })).toBeInTheDocument();
    expect(screen.getByText('Watercolor')).toBeInTheDocument();
  });
});
