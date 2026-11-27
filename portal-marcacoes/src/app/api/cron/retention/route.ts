import { NextResponse } from 'next/server';
import { getSettings } from '@/lib/server/context';
import { isAuthorizedCron } from '@/lib/server/cron';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

/** Anonimiza os dados pessoais de marcações mais antigas do que o período de retenção. */
export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) return new NextResponse('Não autorizado', { status: 401 });
  const settings = await getSettings();
  const { data, error } = await supabaseAdmin().rpc('anonymize_old_bookings', { p_months: settings.retentionMonths });
  if (error) return NextResponse.json({ error: 'Falha na anonimização' }, { status: 500 });
  return NextResponse.json({ anonymized: data });
}
