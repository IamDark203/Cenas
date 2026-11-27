import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import type * as React from 'react';
import { cn } from '@/lib/utils';

const styles = {
  info: 'border-sky-200 bg-sky-50 text-sky-900',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  error: 'border-red-200 bg-red-50 text-red-900',
  warning: 'border-amber-200 bg-amber-50 text-amber-900',
};
const icons = { info: Info, success: CheckCircle2, error: AlertCircle, warning: AlertCircle };

export function Alert({
  variant = 'info',
  className,
  children,
}: { variant?: keyof typeof styles; className?: string; children: React.ReactNode }) {
  const Icon = icons[variant];
  return (
    <div role={variant === 'error' ? 'alert' : 'status'} className={cn('flex gap-3 rounded-md border p-3 text-sm', styles[variant], className)}>
      <Icon aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}
