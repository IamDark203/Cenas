import type * as React from 'react';
import { cn } from '@/lib/utils';
import type { BookingStatus } from '@/lib/types';
import { STATUS_LABEL } from '@/lib/types';

export function Badge({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold', className)} {...props} />;
}

const statusStyle: Record<BookingStatus, string> = {
  confirmed: 'bg-sky-100 text-sky-900',
  cancelled: 'bg-slate-200 text-slate-800',
  done: 'bg-emerald-100 text-emerald-900',
  no_show: 'bg-amber-100 text-amber-900',
};

export function StatusBadge({ status }: { status: BookingStatus }) {
  return <Badge className={statusStyle[status]}>{STATUS_LABEL[status]}</Badge>;
}
