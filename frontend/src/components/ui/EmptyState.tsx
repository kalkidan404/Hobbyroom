import React from 'react';

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[18px] border border-edge bg-paper px-6 py-12 text-center shadow-[0_2px_3px_#16131f06]">
      {icon && (
        <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-wash text-muted">
          {icon}
        </div>
      )}
      <h3 className="font-editorial text-2xl font-medium tracking-[-0.03em] text-ink">
        {title}
      </h3>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
