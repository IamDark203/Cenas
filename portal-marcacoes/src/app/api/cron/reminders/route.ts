import { NextResponse } from 'next/server';
import { serviceDeps } from '@/lib/server/context';
import { isAuthorizedCron } from '@/lib/server/cron';
import { sendReminders } from '@/lib/services/reminderService';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) return new NextResponse('Não autorizado', { status: 401 });
  const result = await sendReminders(await serviceDeps());
  return NextResponse.json(result);
}
