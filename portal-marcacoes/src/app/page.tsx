import { CalendarHeart, Stethoscope } from 'lucide-react';
import Link from 'next/link';
import { CancelButton } from '@/components/booking/cancel-button';
import { Card, CardContent } from '@/components/ui/card';
import { formatLisbon } from '@/lib/rules/time';
import { getSettings, requireUser } from '@/lib/server/context';
import { myUpcomingBookings } from '@/lib/server/myBookings';
import { MODULE_LABEL } from '@/lib/settings';

export default async function HomePage() {
  const user = await requireUser();
  const [settings, bookings] = await Promise.all([getSettings(), myUpcomingBookings(user.id)]);
  const firstName = user.fullName?.split(' ')[0];

  const tiles = [
    { href: '/marcar/massagem', title: 'Marcar massagem', text: settings.massage.location, Icon: CalendarHeart },
    { href: '/marcar/consulta', title: 'Marcar consulta médica', text: settings.medical.location, Icon: Stethoscope },
  ];

  return (
    <div className="space-y-10">
      <section>
        <h1 className="text-2xl font-bold sm:text-3xl">Olá, {firstName}!</h1>
        <p className="mt-2 text-muted">{settings.welcomeText}</p>
      </section>

      <section aria-label="Marcar" className="grid gap-4 sm:grid-cols-2">
        {tiles.map(({ href, title, text, Icon }) => (
          <Link
            key={href}
            href={href}
            className="group flex items-center gap-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm transition hover:border-brand hover:shadow-md sm:flex-col sm:items-start sm:p-8"
          >
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand-strong">
              <Icon aria-hidden className="h-7 w-7" />
            </span>
            <span>
              <span className="block text-lg font-semibold group-hover:text-brand-strong sm:text-xl">{title}</span>
              <span className="mt-1 block text-sm text-muted">{text}</span>
            </span>
          </Link>
        ))}
      </section>

      <section aria-labelledby="minhas">
        <h2 id="minhas" className="mb-4 text-xl font-semibold">As minhas marcações</h2>
        {bookings.length === 0 ? (
          <Card>
            <CardContent className="pt-5 text-muted sm:pt-6">Ainda não tens marcações futuras.</CardContent>
          </Card>
        ) : (
          <ul className="space-y-3">
            {bookings.map((b) => (
              <li key={b.id}>
                <Card>
                  <CardContent className="flex flex-col gap-3 pt-5 sm:flex-row sm:items-center sm:justify-between sm:pt-6">
                    <div>
                      <p className="text-sm font-semibold uppercase tracking-wide text-brand-strong">{MODULE_LABEL[b.module]}</p>
                      <p className="text-lg font-semibold">
                        <Link href={`/marcacoes/${b.id}`} className="hover:underline">
                          {formatLisbon(b.starts_at, "EEEE, d 'de' MMMM")} às {formatLisbon(b.starts_at, 'HH:mm')}
                        </Link>
                      </p>
                      <p className="text-sm text-muted">
                        {b.module === 'massage' ? settings.massage.location : settings.medical.location}
                      </p>
                    </div>
                    <CancelButton
                      bookingId={b.id}
                      allowed={b.canCancel}
                      blockedMessage={b.cancelMessage}
                      label={`a marcação de ${formatLisbon(b.starts_at, "d 'de' MMMM 'às' HH:mm")}`}
                    />
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
