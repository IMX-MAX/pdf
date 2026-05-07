import React from 'react';
import clsx from 'clsx';

type Tone = 'light' | 'dark';

interface BrandLogoProps {
  tone?: Tone;
  showWordmark?: boolean;
  className?: string;
  imageClassName?: string;
}

export default function BrandLogo({
  tone = 'dark',
  showWordmark = true,
  className,
  imageClassName,
}: BrandLogoProps) {
  const src = showWordmark
    ? tone === 'light'
      ? '/brand/salantor-wordmark-light.png'
      : '/brand/salantor-wordmark-dark.png'
    : tone === 'light'
      ? '/brand/salantor-mark-light.png'
      : '/brand/salantor-mark-dark.png';

  return (
    <div className={clsx('inline-flex items-center', className)}>
      <img
        src={src}
        alt="salantor pdf"
        className={clsx('h-8 w-auto object-contain', imageClassName)}
      />
    </div>
  );
}
