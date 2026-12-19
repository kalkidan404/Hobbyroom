import React from 'react';

export function Input({
  className = '',
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`min-h-11 w-full rounded-xl border border-control-edge bg-wash px-3.5 py-2.5 text-sm text-ink placeholder:text-muted focus:border-ink focus:outline-none ${className}`}
      {...props}
    />
  );
}

export function Textarea({
  className = '',
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`w-full rounded-xl border border-control-edge bg-wash px-3.5 py-2.5 text-sm text-ink placeholder:text-muted focus:border-ink focus:outline-none ${className}`}
      {...props}
    />
  );
}

export function Select({
  className = '',
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`min-h-11 w-full rounded-xl border border-control-edge bg-wash px-3.5 py-2.5 text-sm text-ink focus:border-ink focus:outline-none ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}
