import Link from 'next/link';
import { requireAdmin } from '@/lib/server/context';
import { hasRole } from '@/lib/types';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  const isSuper = hasRole(user, 'super_admin');
  const links = [
    { href: '/admin', label: 'Resumo' },
    { href: '/admin/datas', label: 'Datas e horários' },
    { href: '/admin/marcacoes', label: 'Marcações' },
    { href: '/admin/diario', label: 'Vista diária' },
    { href: '/admin/feriados', label: 'Feriados' },
    ...(isSuper
      ? [
          { href: '/admin/configuracoes', label: 'Configurações' },
          { href: '/admin/utilizadores', label: 'Administradores' },
          { href: '/admin/auditoria', label: 'Auditoria' },
        ]
      : []),
  ];
  return (
    <div className="space-y-6">
      <nav aria-label="Administração" className="no-print -mx-4 overflow-x-auto border-b border-slate-200 px-4 sm:mx-0 sm:px-0">
        <ul className="flex gap-1 whitespace-nowrap text-sm">
          {links.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="inline-block rounded-t-md px-3 py-2 font-medium text-muted hover:bg-white hover:text-ink">
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {children}
    </div>
  );
}
