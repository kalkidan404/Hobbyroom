import React from 'react';

export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`overflow-hidden rounded-[18px] border border-edge bg-paper shadow-[0_2px_3px_#16131f06] ${className}`}
    >
      {children}
    </div>
  );
}
