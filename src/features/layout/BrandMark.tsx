interface BrandMarkProps {
  size?: number;
  className?: string;
  cutoutColor?: string;
}

export function BrandMark({
  size = 23,
  className,
  cutoutColor = '#ffffff',
}: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect x="1" y="1" width="22" height="22" rx="6" fill="currentColor" />
      <g stroke={cutoutColor} strokeWidth="0.7" opacity="0.5">
        <line x1="12" y1="12" x2="2" y2="4" />
        <line x1="12" y1="12" x2="22" y2="4" />
        <line x1="12" y1="12" x2="2" y2="12" />
        <line x1="12" y1="12" x2="22" y2="12" />
        <line x1="12" y1="12" x2="2" y2="20" />
        <line x1="12" y1="12" x2="22" y2="20" />
      </g>
      <circle cx="12" cy="12" r="4.2" fill={cutoutColor} />
    </svg>
  );
}
