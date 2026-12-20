import { Link } from 'react-router-dom';

export function Logo({
  to = '/',
  variant = 'default',
}: {
  to?: string;
  variant?: 'default' | 'header';
}) {
  const isHeader = variant === 'header';

  return (
    <Link
      to={to}
      className={`inline-flex items-center gap-2.5 no-underline ${
        isHeader ? 'text-header-text' : 'text-ink'
      }`}
    >
      <span
        className={`grid size-8 shrink-0 place-items-center rounded-[9px] ${
          isHeader
            ? 'border border-header-line/70 bg-header-text/10 text-header-accent'
            : 'bg-plum text-blossom'
        }`}
      >
        <svg aria-hidden="true" width="19" height="19" viewBox="0 0 32 32" fill="currentColor">
          <ellipse cx="16" cy="8.3" rx="3.8" ry="6.1" transform="rotate(0 16 16)" />
          <ellipse cx="16" cy="8.3" rx="3.8" ry="6.1" transform="rotate(60 16 16)" />
          <ellipse cx="16" cy="8.3" rx="3.8" ry="6.1" transform="rotate(120 16 16)" />
          <ellipse cx="16" cy="8.3" rx="3.8" ry="6.1" transform="rotate(180 16 16)" />
          <ellipse cx="16" cy="8.3" rx="3.8" ry="6.1" transform="rotate(240 16 16)" />
          <ellipse cx="16" cy="8.3" rx="3.8" ry="6.1" transform="rotate(300 16 16)" />
          <circle
            cx="16"
            cy="16"
            r="2.3"
            className={isHeader ? 'fill-header-text' : 'fill-decant'}
          />
        </svg>
      </span>
      <span
        className={`font-editorial text-[24px] font-medium leading-none tracking-[-0.035em] ${
          isHeader ? 'text-header-text' : 'text-ink'
        }`}
      >
        hobbyroom<span className={isHeader ? 'text-header-accent' : 'text-moon'}>.</span>
      </span>
    </Link>
  );
}
