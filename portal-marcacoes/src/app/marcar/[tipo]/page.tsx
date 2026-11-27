import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BookingWizard } from '@/components/booking/booking-wizard';
import { bookingWindowEnd, cancelDeadline, formatDeadline } from '@/lib/rules/policy';
import { toDateKey, toMonthKey } from '@/lib/rules/time';
import { getSettings, requireUser, serviceDeps } from '@/lib/server/context';
import { buildAvailability } from '@/lib/services/availability';
import { closureDates, policyContextFor } from '@/lib/services/bookingService';
import { MODULE_LABEL, moduleFromSlug } from '@/lib/settings';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function generateMetadata({ params }: { params: Promise<{ tipo: string }> }): Promise<Metadata> {
  const module = moduleFromSlug((await params).tipo);
  return { title: module === 'massage' ? 'Marcar massagem' : 'Marcar consulta médica' };
}

export default async function BookPage({ params }: { params: Promise<{ tipo: string }> }) {
  const module = moduleFromSlug((await params).tipo);
  if (!module) notFound();
  const user = await requireUser();
  const [settings, deps] = await Promise.all([getSettings(), serviceDeps()]);
  const now = new Date();
  const today = toDateKey(now);
  const mod = module === 'massage' ? settings.massage : settings.medical;
  const until = bookingWindowEnd(now, mod.windowMonths);

  const closures = await closureDates(deps);
  const supabase = await createSupabaseServerClient();
  const [ctx, days, occupancy] = await Promise.all([
    policyContextFor(deps, module, user.email, closures),
    deps.repo.listDays(module, today, until),
    // Ocupação sem dados pessoais, lida com a sessão do utilizador.
    supabase.rpc('slot_occupancy', { p_module: module, p_from: today, p_to: until }),
  ]);
  const blocked = await deps.repo.listBlocked(days.map((d) => d.id));
  const view = buildAvailability({
    ctx,
    days,
    blocked,
    occupancy: (occupancy.data ?? []) as { day_id: string; slot_time: string; taken: number }[],
    fromMonth: toMonthKey(today),
    toMonth: toMonthKey(until),
  });
  const cancelInfo = Object.fromEntries(
    days.map((d) => [d.date, `Poderás desmarcar até ${formatDeadline(cancelDeadline(module, d.date, settings, closures))}.`]),
  );
  const rotationNote =
    module === 'massage' && settings.massage.rotationEnabled
      ? 'Para dar lugar a todos, cada pessoa pode ter no máximo uma massagem por mês e não pode marcar em meses seguidos.'
      : undefined;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link href="/" className="text-sm text-brand-strong underline underline-offset-2">← Voltar ao início</Link>
        <h1 className="mt-2 text-2xl font-bold">{module === 'massage' ? 'Marcar massagem' : 'Marcar consulta médica'}</h1>
        <p className="text-muted">{mod.location}</p>
      </div>
      <BookingWizard
        moduleLabel={MODULE_LABEL[module]}
        location={mod.location}
        instructions={mod.instructions}
        view={view}
        today={today}
        defaultName={user.fullName ?? ''}
        cancelInfo={cancelInfo}
        rotationNote={rotationNote}
      />
    </div>
  );
}
