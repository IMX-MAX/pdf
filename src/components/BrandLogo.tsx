import React from'react';
import clsx from'clsx';

type Tone ='light' |'dark';

interface BrandLogoProps {
  tone?: Tone;
  showWordmark?: boolean;
  className?: string;
  imageClassName?: string;
}

/** Text/SVG brand mark for tria — no external image assets required. */
export default function BrandLogo({
  tone ='dark',
  showWordmark = true,
  className,
  imageClassName,
}: BrandLogoProps) {
  const color = tone ==='light' ?'#ffffff' :'#0f1217';

  return (
    <div className={clsx('inline-flex items-center gap-2', className)} aria-label="tria">
      <svg
        viewBox="0 0 28 28"
        className={clsx('shrink-0', imageClassName ||'h-7 w-7')}
        fill={color}
        aria-hidden
      >
        <rect x="3" y="6" width="11" height="18" rx="3" transform="rotate(-18 8.5 15)" />
        <rect
          x="12"
          y="4"
          width="11"
          height="18"
          rx="3"
          transform="rotate(-18 17.5 13)"
          opacity="0.72"
        />
      </svg>
      {showWordmark && (
        <span
          className="text-[1.15em] font-semibold tracking-tight leading-none"
          style={{ color }}
        >
          tria
        </span>
      )}
    </div>
  );
}
