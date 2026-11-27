'use client';
/**
 * Fluxo de marcação em 3 passos: data → hora → confirmar.
 * Os dias indisponíveis continuam focáveis (aria-disabled) para que o motivo possa ser
 * lido por teclado, toque ou leitor de ecrã.
 */
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useActionState, useMemo, useState } from 'react';
import { createMyBooking } from '@/app/actions/booking';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/form';
import { SubmitButton } from '@/components/ui/submit-button';
import { formatDateKey, formatMonthKey, ucfirst, weekday } from '@/lib/rules/time';
import type { AvailabilityView, DayView } from '@/lib/services/availability';
import type { ActionResult } from '@/lib/types';
import { cn } from '@/lib/utils';

const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const WEEKDAYS_FULL = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];

type CellKind = 'available' | 'full' | 'past_deadline' | 'rotation' | 'beyond_window' | 'limit' | 'no_sessions' | 'past';

const CELL_STYLE: Record<CellKind, string> = {
  available: 'bg-brand-strong text-white hover:bg-brand-deep font-semibold',
  full: 'bg-amber-50 text-amber-900 line-through decoration-amber-700',
  past_deadline: 'bg-slate-100 text-slate-600',
  rotation: 'bg-violet-50 text-violet-900',
  beyond_window: 'bg-slate-50 text-slate-500',
  limit: 'bg-slate-100 text-slate-600',
  no_sessions: 'text-slate-500',
  past: 'text-slate-400',
};

const LEGEND: { kind: CellKind; label: string }[] = [
  { kind: 'available', label: 'Disponível' },
  { kind: 'full', label: 'Esgotado' },
  { kind: 'past_deadline', label: 'Fora de prazo' },
  { kind: 'rotation', label: 'Bloqueado pela regra mensal' },
  { kind: 'no_sessions', label: 'Sem sessões' },
];

interface Props {
  moduleLabel: string;
  location: string;
  instructions: string;
  view: AvailabilityView;
  today: string;
  defaultName: string;
  cancelInfo: Record<string, string>;
  rotationNote?: string;
}

export function BookingWizard({ moduleLabel, location, instructions, view, today, defaultName, cancelInfo, rotationNote }: Props) {
  const firstAvailableMonth = view.days.find((d) => d.available)?.date.slice(0, 7);
  const [monthIdx, setMonthIdx] = useState(Math.max(0, view.months.indexOf(firstAvailableMonth ?? view.months[0])));
  const [selectedDay, setSelectedDay] = useState<DayView | null>(null);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<string | null>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [state, action] = useActionState<ActionResult | null, FormData>(createMyBooking, null);

  const month = view.months[monthIdx];
  const byDate = useMemo(() => new Map(view.days.map((d) => [d.date, d])), [view.days]);
  const monthNotice = view.monthNotices[month];

  const cells = useMemo(() => {
    const [y, m] = month.split('-').map(Number);
    const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const first = `${month}-01`;
    const offset = (weekday(first) + 6) % 7; // segunda = 0
    const list: ({ date: string; kind: CellKind; day?: DayView; message: string } | null)[] = Array(offset).fill(null);
    for (let i = 1; i <= count; i++) {
      const date = `${month}-${String(i).padStart(2, '0')}`;
      const day = byDate.get(date);
      let kind: CellKind;
      let message: string;
      if (date < today) {
        kind = 'past';
        message = 'Este dia já passou.';
      } else if (!day) {
        kind = monthNotice ? 'rotation' : 'no_sessions';
        message = monthNotice ?? 'Não há sessões neste dia.';
        if (!monthNotice) kind = 'no_sessions';
      } else if (day.available) {
        kind = 'available';
        message = `${day.freeSlots} ${day.freeSlots === 1 ? 'vaga livre' : 'vagas livres'}`;
      } else {
        kind = (day.reason as CellKind) ?? 'no_sessions';
        message = day.message ?? 'Indisponível.';
      }
      if (!day && kind === 'rotation') kind = 'no_sessions';
      list.push({ date, kind, day, message });
    }
    return list;
  }, [month, byDate, today, monthNotice]);

  function pickDay(cell: { date: string; kind: CellKind; day?: DayView; message: string }) {
    if (cell.kind !== 'available' || !cell.day) {
      setExplanation(`${formatDateKey(cell.date, "d 'de' MMMM")}: ${cell.message}`);
      return;
    }
    setExplanation(null);
    setSelectedDay(cell.day);
    setSelectedTime(null);
    setStep(2);
  }

  const steps = ['Data', 'Hora', 'Confirmar'];

  return (
    <div className="space-y-6">
      <ol className="flex gap-2 text-sm" aria-label="Passos">
        {steps.map((label, i) => (
          <li
            key={label}
            aria-current={step === i + 1 ? 'step' : undefined}
            className={cn(
              'flex flex-1 items-center gap-2 rounded-md border px-3 py-2',
              step === i + 1 ? 'border-brand-strong bg-brand/10 font-semibold text-brand-deep' : 'border-slate-200 bg-white text-muted',
            )}
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-xs font-bold ring-1 ring-current">{i + 1}</span>
            {label}
          </li>
        ))}
      </ol>

      {step === 1 ? (
        <section aria-labelledby="passo-data" className="space-y-4">
          <h2 id="passo-data" className="text-lg font-semibold">Escolhe a data</h2>
          {rotationNote ? <p className="text-sm text-muted">{rotationNote}</p> : null}
          <div className="rounded-lg border border-slate-200 bg-white p-3 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <Button variant="ghost" size="icon" onClick={() => { setMonthIdx(monthIdx - 1); setExplanation(null); }} disabled={monthIdx === 0} aria-label="Mês anterior">
                <ChevronLeft aria-hidden />
              </Button>
              <p className="text-base font-semibold" aria-live="polite">{ucfirst(formatMonthKey(month))}</p>
              <Button variant="ghost" size="icon" onClick={() => { setMonthIdx(monthIdx + 1); setExplanation(null); }} disabled={monthIdx >= view.months.length - 1} aria-label="Mês seguinte">
                <ChevronRight aria-hidden />
              </Button>
            </div>
            {monthNotice ? <Alert variant="warning" className="mb-3">{monthNotice}</Alert> : null}
            <div role="grid" aria-label={`Calendário de ${formatMonthKey(month)}`} className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAYS.map((w, i) => (
                <div key={w} role="columnheader" aria-label={WEEKDAYS_FULL[i]} className="pb-1 text-xs font-semibold text-muted">{w}</div>
              ))}
              {cells.map((cell, i) =>
                cell ? (
                  <button
                    // biome-ignore lint/suspicious/noArrayIndexKey: posição fixa na grelha
                    key={i}
                    type="button"
                    role="gridcell"
                    onClick={() => pickDay(cell)}
                    aria-disabled={cell.kind !== 'available'}
                    aria-label={`${formatDateKey(cell.date)}. ${cell.message}`}
                    title={cell.message}
                    className={cn('aspect-square min-h-10 rounded-md text-sm transition-colors', CELL_STYLE[cell.kind], cell.kind !== 'available' && 'cursor-help')}
                  >
                    {Number(cell.date.slice(8))}
                  </button>
                ) : (
                  // biome-ignore lint/suspicious/noArrayIndexKey: células vazias
                  <div key={`v${i}`} aria-hidden />
                ),
              )}
            </div>
            <div aria-live="polite" className="min-h-6">
              {explanation ? <p className="mt-3 rounded-md bg-slate-100 p-2 text-sm">{explanation}</p> : null}
            </div>
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted" aria-label="Legenda">
              {LEGEND.map(({ kind, label }) => (
                <li key={kind} className="flex items-center gap-1.5">
                  <span aria-hidden className={cn('inline-block h-4 w-4 rounded border border-slate-200', CELL_STYLE[kind])} />
                  {label}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted">Toca ou passa o rato sobre um dia indisponível para veres o motivo.</p>
          </div>
        </section>
      ) : null}

      {step === 2 && selectedDay ? (
        <section aria-labelledby="passo-hora" className="space-y-4">
          <h2 id="passo-hora" className="text-lg font-semibold">
            Escolhe a hora — <span>{ucfirst(formatDateKey(selectedDay.date))}</span>
          </h2>
          <fieldset>
            <legend className="sr-only">Horas disponíveis</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {selectedDay.slots.map((slot) => {
                const free = slot.state === 'free';
                const checked = selectedTime === slot.time;
                return (
                  <label
                    key={slot.time}
                    className={cn(
                      'flex flex-col items-center rounded-md border p-3 text-center has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-brand/60',
                      free ? 'cursor-pointer border-slate-300 bg-white hover:border-brand' : 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-600',
                      checked && 'border-brand-strong bg-brand/10 ring-2 ring-brand-strong',
                    )}
                  >
                    <input type="radio" name="slot" value={slot.time} disabled={!free} checked={checked} onChange={() => setSelectedTime(slot.time)} className="sr-only" />
                    <span className="text-base font-semibold">{slot.time}</span>
                    <span className="text-xs">{free ? 'Disponível' : slot.state === 'taken' ? 'Ocupado' : 'Indisponível'}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            <Button variant="outline" onClick={() => setStep(1)}>Voltar</Button>
            <Button onClick={() => setStep(3)} disabled={!selectedTime}>Continuar</Button>
          </div>
        </section>
      ) : null}

      {step === 3 && selectedDay && selectedTime ? (
        <section aria-labelledby="passo-confirmar" className="space-y-4">
          <h2 id="passo-confirmar" className="text-lg font-semibold">Confirma a marcação</h2>
          <form action={action} className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted">Tipo</dt><dd className="font-semibold">{moduleLabel}</dd>
              <dt className="text-muted">Data</dt><dd className="font-semibold">{ucfirst(formatDateKey(selectedDay.date))}</dd>
              <dt className="text-muted">Hora</dt><dd className="font-semibold">{selectedTime}–{selectedDay.slots.find((s) => s.time === selectedTime)?.end}</dd>
              <dt className="text-muted">Local</dt><dd className="font-semibold">{location}</dd>
            </dl>
            <input type="hidden" name="dayId" value={selectedDay.dayId} />
            <input type="hidden" name="time" value={selectedTime} />
            <Field label="Nome" htmlFor="fullName" hint="Vem do teu perfil; podes corrigir aqui.">
              <Input id="fullName" name="fullName" defaultValue={defaultName} required minLength={3} maxLength={120} autoComplete="name" />
            </Field>
            <p className="text-sm text-muted">{instructions}</p>
            {cancelInfo[selectedDay.date] ? <p className="text-sm">{cancelInfo[selectedDay.date]}</p> : null}
            {state && !state.ok ? <Alert variant="error">{state.message}</Alert> : null}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
              <Button type="button" variant="outline" onClick={() => setStep(2)}>Voltar</Button>
              <SubmitButton pendingText="A marcar…">Confirmar marcação</SubmitButton>
            </div>
          </form>
        </section>
      ) : null}
    </div>
  );
}
