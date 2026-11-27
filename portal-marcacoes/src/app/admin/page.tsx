import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { addDays, toDateKey } from '@/lib/rules/time';
import { manageableModules } from '@/lib/server/admin';
import { requireAdmin, serviceDeps } from '@/lib/server/context';
import { MODULE_LABEL } from '@/lib/settings';
import { ROLE_LABEL } from '@/lib/types';

export const metadata = { title: 'Administração' };

export default async function AdminHome() {
  const user = await requireAdmin();
  const deps = await serviceDeps();
  const today = toDateKey(new Date());
  const modules = manageableModules(user);
  const stats = await Promise.all(
    modules.map(async (m) => {
      const [todayList, week, days] = await Promise.all([
        deps.repo.listBookings({ module: [m], from: today, to: today, status: ['confirmed'] }),
        deps.repo.listBookings({ module: [m], from: today, to: addDays(today, 7), status: ['confirmed'] }),
        deps.repo.listDays(m, today, addDays(today, 90)),
      ]);
      return { m, today: todayList.length, week: week.length, days: days.length };
    }),
  );
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Administração</h1>
        <p className="text-muted">Perfis: {user.roles.map((r) => ROLE_LABEL[r]).join(', ')}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {stats.map((s) => (
          <Card key={s.m}>
            <CardHeader><CardTitle>{MODULE_LABEL[s.m] === 'Massagem' ? 'Massagens' : 'Consultas médicas'}</CardTitle></CardHeader>
            <CardContent>
              <dl className="grid grid-cols-3 gap-2 text-center">
                <div><dt className="text-xs text-muted">Hoje</dt><dd className="text-2xl font-bold">{s.today}</dd></div>
                <div><dt className="text-xs text-muted">Próx. 7 dias</dt><dd className="text-2xl font-bold">{s.week}</dd></div>
                <div><dt className="text-xs text-muted">Datas (90 dias)</dt><dd className="text-2xl font-bold">{s.days}</dd></div>
              </dl>
              <div className="mt-4 flex flex-wrap gap-3 text-sm">
                <Link className="text-brand-strong underline" href={`/admin/datas?modulo=${s.m}`}>Gerir datas</Link>
                <Link className="text-brand-strong underline" href={`/admin/marcacoes?modulo=${s.m}`}>Ver marcações</Link>
                <Link className="text-brand-strong underline" href={`/admin/diario?modulo=${s.m}&data=${today}`}>Lista de hoje</Link>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
