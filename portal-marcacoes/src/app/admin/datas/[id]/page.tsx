import Link from 'next/link';
import { notFound } from 'next/navigation';
import { removeDayAction, toggleSlotAction, updateDayAction } from '@/app/actions/admin';
import { ScheduleFields } from '@/components/admin/schedule-fields';
import { ActionForm } from '@/components/ui/action-form';
import { StatusBadge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { SubmitButton } from '@/components/ui/submit-button';
import { generateSlotTimes } from '@/lib/rules/slots';
import { formatDateKey, ucfirst } from '@/lib/rules/time';
import { requireModuleAdmin, serviceDeps } from '@/lib/server/context';
import { MODULE_LABEL } from '@/lib/settings';

export const metadata = { title: 'Editar data' };

export default async function DayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const deps = await serviceDeps();
  const day = await deps.repo.getDay(id);
  if (!day) notFound();
  await requireModuleAdmin(day.module);
  const [bookings, blocked] = await Promise.all([
    deps.repo.listBookings({ dayId: id }),
    deps.repo.listBlocked([id]),
  ]);
  const active = bookings.filter((b) => b.status === 'confirmed');
  const slots = generateSlotTimes({ startTime: day.start_time, endTime: day.end_time, slotMinutes: day.slot_minutes });

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/admin/datas?modulo=${day.module}&mes=${day.date.slice(0, 7)}`} className="text-sm text-brand-strong underline">← Voltar ao calendário</Link>
        <h1 className="mt-2 text-2xl font-bold">{ucfirst(formatDateKey(day.date))}</h1>
        <p className="text-muted">{MODULE_LABEL[day.module]} · {active.length} marcação(ões) ativa(s)</p>
      </div>

      <Card>
        <CardHeader><CardTitle>Vagas</CardTitle></CardHeader>
        <CardContent>
          <ul className="divide-y divide-slate-100">
            {slots.map((t) => {
              const isBlocked = blocked.some((b) => b.start_time === t);
              const people = active.filter((b) => b.slot_time === t);
              return (
                <li key={t} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <span className="font-semibold">{t}</span>{' '}
                    <span className="text-sm text-muted">
                      {isBlocked ? 'Bloqueada' : `${people.length}/${day.capacity} ocupada(s)`}
                    </span>
                    {people.length ? <p className="text-sm">{people.map((p) => p.full_name).join(', ')}</p> : null}
                  </div>
                  <ActionForm
                    action={toggleSlotAction}
                    confirmMessage={!isBlocked && people.length ? `Bloquear esta vaga cancela ${people.length} marcação(ões) e avisa as pessoas por email. Continuar?` : undefined}
                  >
                    <input type="hidden" name="dayId" value={id} />
                    <input type="hidden" name="time" value={t} />
                    <input type="hidden" name="block" value={isBlocked ? '0' : '1'} />
                    <SubmitButton size="sm" variant="outline">{isBlocked ? 'Desbloquear' : 'Bloquear'}</SubmitButton>
                  </ActionForm>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Alterar horário</CardTitle></CardHeader>
        <CardContent>
          <ActionForm action={updateDayAction} className="space-y-3">
            <input type="hidden" name="dayId" value={id} />
            <ScheduleFields defaults={{ startTime: day.start_time, endTime: day.end_time, slotMinutes: day.slot_minutes, capacity: day.capacity }} idPrefix="edit" />
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="confirm" className="mt-0.5 h-4 w-4" />
              Confirmo que, se a alteração afetar marcações, estas são canceladas e as pessoas avisadas por email.
            </label>
            <SubmitButton>Guardar horário</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>

      <Card className="border-red-200">
        <CardHeader><CardTitle className="text-red-800">Remover data</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm">
            {active.length
              ? `Atenção: esta data tem ${active.length} pessoa(s) marcada(s). Ao remover, as marcações são canceladas e cada pessoa recebe um email.`
              : 'Esta data não tem marcações ativas.'}
          </p>
          <ActionForm
            action={removeDayAction}
            confirmMessage={active.length ? `Remover a data vai cancelar ${active.length} marcação(ões) e avisar as pessoas por email. Confirmas?` : 'Remover esta data?'}
          >
            <input type="hidden" name="dayId" value={id} />
            <SubmitButton variant="destructive">Remover data</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>

      {bookings.length ? (
        <Card>
          <CardHeader><CardTitle>Histórico de marcações deste dia</CardTitle></CardHeader>
          <CardContent>
            <ul className="space-y-1 text-sm">
              {bookings.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center gap-2">
                  <span className="font-mono">{b.slot_time}</span> {b.full_name} <span className="text-muted">({b.email})</span> <StatusBadge status={b.status} />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
