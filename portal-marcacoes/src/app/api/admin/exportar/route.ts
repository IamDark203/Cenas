import { type NextRequest, NextResponse } from 'next/server';
import { formatLisbon } from '@/lib/rules/time';
import { pickModule } from '@/lib/server/admin';
import { toFilter } from '@/lib/server/bookingQuery';
import { getCurrentUser, serviceDeps } from '@/lib/server/context';
import { MODULE_LABEL } from '@/lib/settings';
import { STATUS_LABEL } from '@/lib/types';

function csvCell(value: string): string {
  // Evita injeção de fórmulas no Excel e escapa aspas.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** Exporta as marcações filtradas em CSV (separador ';' e BOM, abre diretamente no Excel em PT). */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  const sp = request.nextUrl.searchParams;
  const module = user ? pickModule(user, sp.get('modulo') ?? undefined) : null;
  if (!user || !module || sp.get('modulo') !== module) return new NextResponse('Sem permissão', { status: 403 });
  const deps = await serviceDeps();
  const bookings = await deps.repo.listBookings(
    toFilter(module, { de: sp.get('de') ?? undefined, ate: sp.get('ate') ?? undefined, estado: sp.get('estado') ?? undefined, q: sp.get('q') ?? undefined }),
  );
  const header = ['Tipo', 'Data', 'Hora início', 'Hora fim', 'Nome', 'Email', 'Estado', 'Exceção', 'Criada em', 'Cancelada por'];
  const rows = bookings.map((b) => [
    MODULE_LABEL[b.module],
    formatLisbon(b.starts_at, 'dd/MM/yyyy'),
    formatLisbon(b.starts_at, 'HH:mm'),
    formatLisbon(b.ends_at, 'HH:mm'),
    b.full_name,
    b.email,
    STATUS_LABEL[b.status],
    b.override_reason ?? '',
    formatLisbon(b.created_at, 'dd/MM/yyyy HH:mm'),
    b.cancelled_by ?? '',
  ]);
  const csv = `﻿${[header, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n')}\r\n`;
  await deps.repo.audit({ actorEmail: user.email, action: 'booking.export', entity: 'booking', details: { module, count: bookings.length } });
  return new NextResponse(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="marcacoes-${module}-${formatLisbon(new Date(), 'yyyy-MM-dd')}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
