import React from 'react';

export function Badge({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-wash px-2.5 py-1 text-[12px] font-bold text-ink ${className}`}
    >
      {children}
    </span>
  );
}
