import type * as React from 'react';
import { cn } from '@/lib/utils';

const field =
  'block w-full rounded-md border border-slate-300 bg-white px-3 text-base text-ink placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-brand/50 focus-visible:border-brand-strong disabled:bg-slate-100';

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(field, 'h-11', className)} {...props} />;
}
export function Select({ className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(field, 'h-11', className)} {...props} />;
}
export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(field, 'min-h-24 py-2', className)} {...props} />;
}
export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  // biome-ignore lint/a11y/noLabelWithoutControl: o htmlFor é passado pelas props
  return <label className={cn('mb-1.5 block text-sm font-medium text-ink', className)} {...props} />;
}
export function Field({ label, htmlFor, hint, children }: { label: string; htmlFor: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}
