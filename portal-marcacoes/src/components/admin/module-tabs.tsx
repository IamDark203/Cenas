import Link from 'next/link';
import { MODULE_LABEL, type Module } from '@/lib/settings';
import { cn } from '@/lib/utils';

export function ModuleTabs({ modules, current, basePath, extra = '' }: { modules: Module[]; current: Module; basePath: string; extra?: string }) {
  if (modules.length < 2) return null;
  return (
    <nav aria-label="Módulo" className="no-print mb-4 inline-flex rounded-md border border-slate-200 bg-white p-1">
      {modules.map((m) => (
        <Link
          key={m}
          href={`${basePath}?modulo=${m}${extra}`}
          aria-current={m === current ? 'page' : undefined}
          className={cn('rounded px-3 py-1.5 text-sm font-medium', m === current ? 'bg-brand-strong text-white' : 'hover:bg-slate-100')}
        >
          {m === 'massage' ? 'Massagens' : MODULE_LABEL[m] === 'Consulta médica' ? 'Consultas' : m}
        </Link>
      ))}
    </nav>
  );
}
