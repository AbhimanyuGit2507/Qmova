import * as React from 'react';
import { cn } from '@/lib/utils';
import { TONE_CLASSES, type StatusTone } from '@/lib/visit-status';

export interface NoticeProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  tone?: StatusTone;
  title?: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}

/** Inline message box (info, success, warning, danger, neutral). */
export function Notice({ tone = 'info', title, icon, action, className, children, ...props }: NoticeProps) {
  return (
    <div
      role={tone === 'danger' || tone === 'warning' ? 'alert' : 'status'}
      className={cn('flex items-start gap-2.5 rounded-lg px-3.5 py-2.5 text-[0.8125rem] leading-snug', TONE_CLASSES[tone].soft, className)}
      {...props}
    >
      {icon && <span className="mt-0.5 shrink-0 [&_svg]:size-4">{icon}</span>}
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn(title ? 'mt-0.5' : undefined, 'opacity-90')}>{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
