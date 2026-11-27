import Link from 'next/link';
import { redirect } from 'next/navigation';
import { addDaysAction, saveDefaultScheduleAction } from '@/app/actions/admin';
import { ModuleTabs } from '@/components/admin/module-tabs';
import { ScheduleFields } from '@/components/admin/schedule-fields';
import { ActionForm } from '@/components/ui/action-form';
import { Alert } from '@/components/ui/alert';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/form';
import { SubmitButton } from '@/components/ui/submit-button';
import { generateSlotTimes } from '@/lib/rules/slots';
import { addMonthsToMonthKey, daysInMonth, formatMonthKey, toDateKey, toMonthKey, weekday, ucfirst } from '@/lib/rules/time';
import { manageableModules, pickModule } from '@/lib/server/admin';
import { requireAdmin, serviceDeps } from '@/lib/server/context';
import { moduleSettings } from '@/lib/settings';
import { cn } from '@/lib/utils';

export const metadata = { title: 'Datas e horários' };
const WEEKDAYS = [
  { v: 1, l: 'Seg' }, { v: 2, l: 'Ter' }, { v: 3, l: 'Qua' }, { v: 4, l: 'Qui' }, { v: 5, l: 'Sex' }, { v: 6, l: 'Sáb' },
];

export default async function DatesPage({ searchParams }: { searchParams: Promise<{ modulo?: string; mes?: string; removida?: string }> }) {
  const sp = await searchParams;
  const user = await requireAdmin();
  const module = pickModule(user, sp.modulo);
  if (!module) redirect('/admin');
  const deps = await serviceDeps();
  const month = /^\d{4}-\d{2}$/.test(sp.mes ?? '') ? (sp.mes as string) : toMonthKey(toDateKey(new Date()));
  const dates = daysInMonth(month);
  const from = dates[0];
  const to = dates[dates.length - 1];
  const [days, bookings] = await Promise.all([
    deps.repo.listDays(module, from, to),
    deps.repo.listBookings({ module: [module], from, to, status: ['confirmed', 'done', 'no_show'] }),
  ]);
  const blocked = await deps.repo.listBlocked(days.map((d) => d.id));
  const defaults = moduleSettings(deps.settings, module);
  const byDate = new Map(
    days.map((d) => {
      const slots = generateSlotTimes({ startTime: d.start_time, endTime: d.end_time, slotMinutes: d.slot_minutes })
        .filter((t) => !blocked.some((b) => b.day_id === d.id && b.start_time === t));
      return [d.date, { day: d, total: slots.length * d.capacity, taken: bookings.filter((b) => b.day_id === d.id).length }];
    }),
  );
  const offset = (weekday(from) + 6) % 7;
  const nav = (m: string) => `/admin/datas?modulo=${module}&mes=${m}`;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Datas e horários</h1>
      <ModuleTabs modules={manageableModules(user)} current={module} basePath="/admin/datas" />
      {sp.removida ? <Alert variant="success">Data removida. As pessoas afetadas foram notificadas por email.</Alert> : null}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <Link className="rounded-md px-3 py-2 text-sm hover:bg-slate-100" href={nav(addMonthsToMonthKey(month, -1))} aria-label="Mês anterior">←</Link>
          <CardTitle >{ucfirst(formatMonthKey(month))}</CardTitle>
          <Link className="rounded-md px-3 py-2 text-sm hover:bg-slate-100" href={nav(addMonthsToMonthKey(month, 1))} aria-label="Mês seguinte">→</Link>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-7 gap-1 text-center text-xs">
            {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((w) => <div key={w} className="font-semibold text-muted">{w}</div>)}
            {Array.from({ length: offset }, (_, i) => <div key={`e${i}`} />)}
            {dates.map((date) => {
              const info = byDate.get(date);
              const n = Number(date.slice(8));
              if (!info) return <div key={date} className="min-h-16 rounded-md border border-slate-100 p-1 text-left text-slate-400">{n}</div>;
              const full = info.taken >= info.total;
              return (
                <Link
                  key={date}
                  href={`/admin/datas/${info.day.id}`}
                  className={cn('min-h-16 rounded-md border p-1 text-left hover:border-brand', full ? 'border-amber-300 bg-amber-50' : 'border-brand/40 bg-brand/10')}
                  aria-label={`${date}: ${info.taken} de ${info.total} vagas ocupadas`}
                >
                  <span className="block font-semibold">{n}</span>
                  <span className="block text-[11px] leading-tight">{info.taken}/{info.total} <span className="hidden sm:inline">vagas ocupadas</span></span>
                </Link>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Adicionar uma data</CardTitle></CardHeader>
          <CardContent>
            <ActionForm action={addDaysAction} className="space-y-3">
              <input type="hidden" name="module" value={module} />
              <input type="hidden" name="mode" value="single" />
              <Field label="Data" htmlFor="single-date"><Input id="single-date" name="date" type="date" required /></Field>
              <ScheduleFields defaults={defaults} idPrefix="single" />
              <SubmitButton>Adicionar data</SubmitButton>
            </ActionForm>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Adicionar em série</CardTitle></CardHeader>
          <CardContent>
            <ActionForm action={addDaysAction} className="space-y-3">
              <input type="hidden" name="module" value={module} />
              <input type="hidden" name="mode" value="series" />
              <div className="grid grid-cols-2 gap-3">
                <Field label="De" htmlFor="s-from"><Input id="s-from" name="from" type="date" required /></Field>
                <Field label="Até" htmlFor="s-to"><Input id="s-to" name="to" type="date" required /></Field>
              </div>
              <fieldset>
                <legend className="mb-1.5 text-sm font-medium">Dias da semana</legend>
                <div className="flex flex-wrap gap-3">
                  {WEEKDAYS.map((w) => (
                    <label key={w.v} className="flex items-center gap-1.5 text-sm">
                      <input type="checkbox" name="weekdays" value={w.v} className="h-4 w-4" /> {w.l}
                    </label>
                  ))}
                </div>
              </fieldset>
              <ScheduleFields defaults={defaults} idPrefix="series" />
              <SubmitButton>Adicionar série</SubmitButton>
            </ActionForm>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Horário padrão deste módulo</CardTitle></CardHeader>
        <CardContent>
          <ActionForm action={saveDefaultScheduleAction} className="space-y-3">
            <input type="hidden" name="module" value={module} />
            <ScheduleFields defaults={defaults} idPrefix="default" />
            <SubmitButton variant="outline">Guardar horário padrão</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>
    </div>
  );
}
