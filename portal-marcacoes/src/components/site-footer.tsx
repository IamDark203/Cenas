import Link from 'next/link';
import { getSettings } from '@/lib/server/context';

export async function SiteFooter() {
  const settings = await getSettings();
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-5 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>© {new Date().getFullYear()} {settings.companyName} · Portal de Marcações</p>
        <p className="flex gap-4">
          <Link className="underline underline-offset-2 hover:text-ink" href="/privacidade">Política de privacidade</Link>
          <a className="underline underline-offset-2 hover:text-ink" href={`mailto:${settings.contactEmail}`}>Contacto</a>
        </p>
      </div>
    </footer>
  );
}
