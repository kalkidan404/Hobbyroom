export function Avatar({
  src,
  name,
  size = 'md',
  className = '',
}: {
  src?: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const sizeClass =
    size === 'sm'
      ? 'size-8 text-xs'
      : size === 'lg'
        ? 'size-12 text-base'
        : size === 'xl'
          ? 'size-20 text-2xl'
          : 'size-[42px] text-sm';

  const initials = (name || 'H')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={`shrink-0 rounded-full bg-decant object-cover ${sizeClass} ${className}`}
      />
    );
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-full bg-decant font-bold text-night ${sizeClass} ${className}`}
      aria-label={name}
    >
      {initials}
    </div>
  );
}
