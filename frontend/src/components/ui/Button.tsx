import React from 'react';

type Variant = 'primary' | 'soft' | 'outline' | 'clear' | 'danger';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'sm' | 'md';
}

const VARIANT_CLASSES: Record<Variant, string> = {
  primary: 'bg-action text-on-action hover:bg-action-hover',
  soft: 'bg-decant text-night hover:bg-blossom',
  outline: 'border border-control-edge bg-transparent text-ink hover:bg-wash',
  clear: 'bg-transparent text-ink hover:bg-wash',
  danger: 'bg-night text-blossom hover:bg-plum',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}: ButtonProps) {
  const sizeClass = size === 'sm' ? 'min-h-9 px-3 py-1.5 text-xs' : 'min-h-11 px-4 py-2 text-sm';
  return (
    <button
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[10px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${sizeClass} ${VARIANT_CLASSES[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
