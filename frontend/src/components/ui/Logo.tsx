import { Link } from 'react-router-dom';

export function Logo({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5 text-ink no-underline">
      <span className="grid size-9 shrink-0 place-items-center rounded-[11px] bg-plum text-blossom">
        <svg aria-hidden="true" width="23" height="23" viewBox="0 0 32 32" fill="currentColor">
          <ellipse cx="16" cy="8.3" rx="3.8" ry="6.1" transform="rotate(0 16 16)" />
          <ellipse cx="16" cy="8.3" rx="3.8" ry="6.1" transform="rotate(60 16 16)" />
          <ellipse cx="16" cy="8.3" rx="3.8" ry="6.1" transform="rotate(120 16 16)" />
          <ellipse cx="16" cy="8.3" rx="3.8" ry="6.1" transform="rotate(180 16 16)" />
          <ellipse cx="16" cy="8.3" rx="3.8" ry="6.1" transform="rotate(240 16 16)" />
          <ellipse cx="16" cy="8.3" rx="3.8" ry="6.1" transform="rotate(300 16 16)" />
          <circle cx="16" cy="16" r="2.3" className="fill-decant" />
        </svg>
      </span>
      <span className="font-editorial text-[27px] font-medium leading-none tracking-[-0.035em] text-ink">
        hobbyroom<span className="text-moon">.</span>
      </span>
    </Link>
  );
}
