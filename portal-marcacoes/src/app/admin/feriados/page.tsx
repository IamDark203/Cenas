import { addClosureAction, removeClosureAction } from '@/app/actions/admin';
import { ActionForm } from '@/components/ui/action-form';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/form';
import { SubmitButton } from '@/components/ui/submit-button';
import { portugueseHolidays } from '@/lib/rules/holidays';
import { formatDateKey, toDateKey, ucfirst } from '@/lib/rules/time';
import { requireAdmin, serviceDeps } from '@/lib/server/context';

export const metadata = { title: 'Feriados e encerramentos' };

export default async function HolidaysPage() {
  await requireAdmin();
  const deps = await serviceDeps();
  const closures = await deps.repo.listClosures();
  const year = Number(toDateKey(new Date()).slice(0, 4));
  const holidays = [...portugueseHolidays(year), ...portugueseHolidays(year + 1)];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Feriados e encerramentos</h1>
      <p className="text-muted">Estes dias não contam como dias úteis para os prazos das massagens.</p>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Tolerâncias e encerramentos</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <ActionForm action={addClosureAction} className="grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
              <Field label="Data" htmlFor="c-date"><Input id="c-date" name="date" type="date" required /></Field>
              <Field label="Descrição" htmlFor="c-name"><Input id="c-name" name="name" placeholder="Tolerância de Carnaval" required maxLength={120} /></Field>
              <SubmitButton>Adicionar</SubmitButton>
            </ActionForm>
            {closures.length === 0 ? <p className="text-sm text-muted">Ainda não há dias extra.</p> : (
              <ul className="divide-y divide-slate-100">
                {closures.map((c) => (
                  <li key={c.date} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <span><strong>{ucfirst(formatDateKey(c.date, "EEE, d 'de' MMMM yyyy"))}</strong> — {c.name}</span>
                    <ActionForm action={removeClosureAction} confirmMessage="Remover este dia?">
                      <input type="hidden" name="date" value={c.date} />
                      <SubmitButton size="sm" variant="ghost">Remover</SubmitButton>
                    </ActionForm>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Feriados pré-carregados ({year}–{year + 1})</CardTitle></CardHeader>
          <CardContent>
            <ul className="space-y-1 text-sm">
              {holidays.map((h) => (
                <li key={h.date}><span>{ucfirst(formatDateKey(h.date, "EEE, dd/MM/yyyy"))}</span> — {h.name}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
