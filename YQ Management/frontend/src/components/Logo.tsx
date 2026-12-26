import React from 'react';
import Link from 'next/link';
import { Wordmark } from '@/components/brand/Wordmark';

interface LogoProps {
  className?: string;
  height?: number;
  href?: string;
  forceTheme?: 'light' | 'dark';
}

const INK = {
  light: 'text-navy-900',
  dark: 'text-white',
  auto: 'text-navy-900 dark:text-white',
};

/** The logo inside the product, with letters that follow the theme. */
export const Logo: React.FC<LogoProps> = ({ className = '', height = 30, href = '/', forceTheme }) => {
  const content = (
    <span className={`relative flex items-center ${INK[forceTheme ?? 'auto']} ${className}`} style={{ height }}>
      <Wordmark height={height} />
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
