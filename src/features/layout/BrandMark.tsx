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
      <rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="currentColor" />
      <path d="M5.5 18.5L18.5 5.5" stroke={cutoutColor} strokeWidth="2" strokeLinecap="round" />
      <path
        d="M13 14.5H17.5M11 17.5H17.5"
        stroke={cutoutColor}
        strokeWidth="1.7"
        strokeLinecap="round"
        opacity="0.88"
      />
    </svg>
  );
}
