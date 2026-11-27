import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CancelButton } from '@/components/booking/cancel-button';
import { Alert } from '@/components/ui/alert';
import { StatusBadge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatLisbon, ucfirst } from '@/lib/rules/time';
import { getSettings, requireUser } from '@/lib/server/context';
import { closureList, withCancelInfo } from '@/lib/server/myBookings';
import { MODULE_LABEL, moduleSettings } from '@/lib/settings';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { Booking } from '@/lib/types';

export const metadata: Metadata = { title: 'Marcação' };

export default async function BookingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ nova?: string }> }) {
  const [{ id }, { nova }] = await Promise.all([params, searchParams]);
  const user = await requireUser();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createSupabaseServerClient();
  // RLS: só devolve a marcação se for do próprio utilizador (ou de um admin do módulo).
  const { data } = await supabase.from('bookings').select('*').eq('id', id).eq('user_id', user.id).maybeSingle();
  if (!data) notFound();
  const [settings, closures] = await Promise.all([getSettings(), closureList()]);
  const b = withCancelInfo(data as Booking, settings, closures);
  const mod = moduleSettings(settings, b.module);

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <Link href="/" className="text-sm text-brand-strong underline underline-offset-2">← Voltar ao início</Link>
      {nova ? <Alert variant="success">Marcação confirmada! Enviámos-te um email com os detalhes e o convite para o calendário.</Alert> : null}
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-3">
          <CardTitle className="text-xl">{MODULE_LABEL[b.module]}</CardTitle>
          <StatusBadge status={b.status} />
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
            <dt className="text-muted">Data</dt><dd className="font-semibold">{ucfirst(formatLisbon(b.starts_at, "EEEE, d 'de' MMMM 'de' yyyy"))}</dd>
            <dt className="text-muted">Hora</dt><dd className="font-semibold">{formatLisbon(b.starts_at, 'HH:mm')}–{formatLisbon(b.ends_at, 'HH:mm')}</dd>
            <dt className="text-muted">Local</dt><dd className="font-semibold">{mod.location}</dd>
            <dt className="text-muted">Nome</dt><dd>{b.full_name}</dd>
          </dl>
          <p className="text-sm text-muted">{mod.instructions}</p>
          {b.status === 'confirmed' ? (
            <div className="space-y-2 border-t border-slate-200 pt-4">
              {b.canCancel ? <p className="text-sm">{b.cancelMessage}</p> : null}
              <CancelButton bookingId={b.id} allowed={b.canCancel} blockedMessage={b.cancelMessage} label="esta marcação" />
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
