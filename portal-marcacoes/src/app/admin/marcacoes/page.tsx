import { redirect } from 'next/navigation';
import { adminCreateBookingAction } from '@/app/actions/admin';
import { BookingRowActions } from '@/components/admin/booking-row-actions';
import { ModuleTabs } from '@/components/admin/module-tabs';
import { ActionForm } from '@/components/ui/action-form';
import { StatusBadge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input, Select } from '@/components/ui/form';
import { SubmitButton } from '@/components/ui/submit-button';
import { addMonths, formatDateKey, formatLisbon, toDateKey } from '@/lib/rules/time';
import { manageableModules, pickModule } from '@/lib/server/admin';
import { type BookingQuery, toFilter } from '@/lib/server/bookingQuery';
import { requireAdmin, serviceDeps } from '@/lib/server/context';
import { hasRole, STATUS_LABEL } from '@/lib/types';

export const metadata = { title: 'Marcações' };

export default async function AdminBookingsPage({ searchParams }: { searchParams: Promise<BookingQuery & { modulo?: string }> }) {
  const sp = await searchParams;
  const user = await requireAdmin();
  const module = pickModule(user, sp.modulo);
  if (!module) redirect('/admin');
  const deps = await serviceDeps();
  const today = toDateKey(new Date());
  const query: BookingQuery = { de: sp.de ?? today, ate: sp.ate, estado: sp.estado, q: sp.q };
  const [bookings, upcomingDays] = await Promise.all([
    deps.repo.listBookings(toFilter(module, query)),
    deps.repo.listDays(module, today, addMonths(today, 12)),
  ]);
  const qs = new URLSearchParams({ modulo: module, ...Object.fromEntries(Object.entries(query).filter(([, v]) => v)) });
  const now = Date.now();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Marcações</h1>
      <ModuleTabs modules={manageableModules(user)} current={module} basePath="/admin/marcacoes" />

      <form method="get" className="no-print grid gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-5 sm:items-end" role="search">
        <input type="hidden" name="modulo" value={module} />
        <Field label="De" htmlFor="f-de"><Input id="f-de" name="de" type="date" defaultValue={query.de} /></Field>
        <Field label="Até" htmlFor="f-ate"><Input id="f-ate" name="ate" type="date" defaultValue={query.ate} /></Field>
        <Field label="Estado" htmlFor="f-estado">
          <Select id="f-estado" name="estado" defaultValue={query.estado ?? ''}>
            <option value="">Todos</option>
            {Object.entries(STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </Field>
        <Field label="Nome ou email" htmlFor="f-q"><Input id="f-q" name="q" type="search" defaultValue={query.q} /></Field>
        <div className="flex gap-2">
          <button type="submit" className={buttonVariants()}>Filtrar</button>
          <a className={buttonVariants({ variant: 'outline' })} href={`/api/admin/exportar?${qs}`}>Exportar CSV</a>
        </div>
      </form>

      <Card>
        <CardContent className="overflow-x-auto pt-5 sm:pt-6">
          <p className="mb-3 text-sm text-muted">{bookings.length} marcação(ões)</p>
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-muted">
              <tr><th scope="col" className="py-2">Data</th><th scope="col">Hora</th><th scope="col">Nome</th><th scope="col">Email</th><th scope="col">Estado</th><th scope="col"><span className="sr-only">Ações</span></th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bookings.map((b) => (
                <tr key={b.id}>
                  <td className="py-2">{formatLisbon(b.starts_at, 'dd/MM/yyyy')}</td>
                  <td>{formatLisbon(b.starts_at, 'HH:mm')}</td>
                  <td>{b.full_name}{b.override_reason ? <span className="block text-xs text-violet-800">Exceção: {b.override_reason}</span> : null}</td>
                  <td className="break-all">{b.email}</td>
                  <td><StatusBadge status={b.status} /></td>
                  <td><BookingRowActions id={b.id} status={b.status} isPast={new Date(b.starts_at).getTime() < now} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card className="no-print">
        <CardHeader><CardTitle>Criar marcação manualmente</CardTitle></CardHeader>
        <CardContent>
          <ActionForm action={adminCreateBookingAction} className="grid gap-3 sm:grid-cols-2">
            <Field label="Data" htmlFor="m-day">
              <Select id="m-day" name="dayId" required>
                {upcomingDays.map((d) => <option key={d.id} value={d.id}>{formatDateKey(d.date, "EEE, dd/MM/yyyy")} ({d.start_time}–{d.end_time})</option>)}
              </Select>
            </Field>
            <Field label="Hora (HH:MM)" htmlFor="m-time"><Input id="m-time" name="time" type="time" required /></Field>
            <Field label="Email" htmlFor="m-email"><Input id="m-email" name="email" type="email" required /></Field>
            <Field label="Nome completo" htmlFor="m-name"><Input id="m-name" name="fullName" required /></Field>
            {hasRole(user, 'super_admin') ? (
              <div className="sm:col-span-2">
                <Field label="Exceção à regra de rotação/limite (motivo)" htmlFor="m-ov" hint="Só para o super-admin. Se preencheres, a regra é ignorada para esta marcação e o motivo fica registado.">
                  <Input id="m-ov" name="overrideReason" maxLength={300} />
                </Field>
              </div>
            ) : null}
            <div className="sm:col-span-2"><SubmitButton>Criar marcação</SubmitButton></div>
          </ActionForm>
        </CardContent>
      </Card>
    </div>
  );
}
