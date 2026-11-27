import { redirect } from 'next/navigation';
import { ModuleTabs } from '@/components/admin/module-tabs';
import { PrintButton } from '@/components/admin/print-button';
import { buttonVariants } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/form';
import { generateSlotTimes } from '@/lib/rules/slots';
import { formatDateKey, isDateKey, toDateKey, ucfirst } from '@/lib/rules/time';
import { manageableModules, pickModule } from '@/lib/server/admin';
import { requireAdmin, serviceDeps } from '@/lib/server/context';
import { moduleSettings } from '@/lib/settings';
import { STATUS_LABEL } from '@/lib/types';

export const metadata = { title: 'Vista diária' };

export default async function DailyPage({ searchParams }: { searchParams: Promise<{ modulo?: string; data?: string }> }) {
  const sp = await searchParams;
  const user = await requireAdmin();
  const module = pickModule(user, sp.modulo);
  if (!module) redirect('/admin');
  const date = sp.data && isDateKey(sp.data) ? sp.data : toDateKey(new Date());
  const deps = await serviceDeps();
  const day = await deps.repo.findActiveDay(module, date);
  const bookings = await deps.repo.listBookings({ module: [module], from: date, to: date, status: ['confirmed', 'done', 'no_show'] });
  const slots = day ? generateSlotTimes({ startTime: day.start_time, endTime: day.end_time, slotMinutes: day.slot_minutes }) : [];
  const title = module === 'massage' ? 'Massagens' : 'Consultas médicas';

  return (
    <div className="space-y-4">
      <ModuleTabs modules={manageableModules(user)} current={module} basePath="/admin/diario" extra={`&data=${date}`} />
      <form method="get" className="no-print flex flex-wrap items-end gap-3">
        <input type="hidden" name="modulo" value={module} />
        <Field label="Dia" htmlFor="d-data"><Input id="d-data" name="data" type="date" defaultValue={date} /></Field>
        <button type="submit" className={buttonVariants({ variant: 'outline' })}>Ver</button>
        <PrintButton />
      </form>
      <div className="rounded-lg border border-slate-200 bg-white p-5 print:border-0 print:p-0">
        <h1 className="text-xl font-bold">{title} — <span>{ucfirst(formatDateKey(date))}</span></h1>
        <p className="mb-4 text-sm text-muted">{moduleSettings(deps.settings, module).location}</p>
        {!day && bookings.length === 0 ? <p>Não há sessões neste dia.</p> : (
          <table className="w-full text-left text-sm">
            <thead className="border-b-2 border-slate-300">
              <tr><th scope="col" className="w-20 py-2">Hora</th><th scope="col">Nome</th><th scope="col" className="w-28">Estado</th><th scope="col" className="w-24">Presença</th></tr>
            </thead>
            <tbody>
              {(slots.length ? slots : [...new Set(bookings.map((b) => b.slot_time))].sort()).map((t) => {
                const list = bookings.filter((b) => b.slot_time === t);
                if (list.length === 0) return <tr key={t} className="border-b border-slate-100"><td className="py-2 font-mono">{t}</td><td className="text-muted">—</td><td /><td /></tr>;
                return list.map((b) => (
                  <tr key={b.id} className="border-b border-slate-100">
                    <td className="py-2 font-mono">{t}</td>
                    <td className="font-medium">{b.full_name}</td>
                    <td>{STATUS_LABEL[b.status]}</td>
                    <td><span aria-hidden className="inline-block h-4 w-4 border border-slate-500" /></td>
                  </tr>
                ));
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
