import Image from 'next/image';
import Link from 'next/link';
import { signOut } from '@/app/actions/auth';
import { getCurrentUser, getSettings } from '@/lib/server/context';

export async function SiteHeader() {
  const [settings, user] = await Promise.all([getSettings(), getCurrentUser()]);
  return (
    <header className="border-b-4 border-brand bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-3 rounded-md" aria-label={`Início — Marcações ${settings.companyName}`}>
          <Image src={settings.logoUrl} alt={settings.companyName} width={120} height={81} priority className="h-10 w-auto" />
          <span className="hidden border-l border-slate-300 pl-3 text-sm font-semibold text-muted sm:inline">Marcações</span>
        </Link>
        {user ? (
          <nav aria-label="Principal" className="flex items-center gap-1 text-sm">
            <Link className="rounded-md px-3 py-2 font-medium hover:bg-slate-100" href="/">Início</Link>
            <Link className="rounded-md px-3 py-2 font-medium hover:bg-slate-100" href="/perfil">Perfil</Link>
            {user.roles.length > 0 ? (
              <Link className="rounded-md px-3 py-2 font-medium hover:bg-slate-100" href="/admin">Administração</Link>
            ) : null}
            <form action={signOut}>
              <button type="submit" className="cursor-pointer rounded-md px-3 py-2 font-medium hover:bg-slate-100">Sair</button>
            </form>
          </nav>
        ) : null}
      </div>
    </header>
  );
}
