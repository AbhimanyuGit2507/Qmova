import React from 'react';
import Link from 'next/link';
import { Wordmark } from '@/components/brand/Wordmark';

interface LogoProps {
  className?: string;
  width?: number;
  height?: number;
  href?: string;
  forceTheme?: 'light' | 'dark';
}

const INK = {
  light: 'text-[#0B0F14]',
  dark: 'text-white',
  auto: 'text-[#0B0F14] dark:text-white',
};

/** The logo inside the product: brand blue, with letters that follow the theme. */
export const Logo: React.FC<LogoProps> = ({ className = '', width = 151, height = 24, href = '/', forceTheme }) => {
  const resolvedHeight = height || Math.round((width * 124) / 800);
  const content = (
    <span className={`relative flex items-center ${INK[forceTheme ?? 'auto']} ${className}`} style={{ height: resolvedHeight }}>
      <Wordmark height={resolvedHeight} />
    </span>
  );

  if (href) {
    return (
      <Link href={href} className="flex items-center">
        {content}
      </Link>
    );
  }

  return content;
};
