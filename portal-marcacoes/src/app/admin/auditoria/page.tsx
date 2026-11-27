import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/form';
import { formatLisbon } from '@/lib/rules/time';
import { requireSuperAdmin } from '@/lib/server/context';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const metadata = { title: 'Auditoria' };

const ACTIONS: Record<string, string> = {
  'booking.create': 'Marcação criada',
  'booking.override': 'Marcação com exceção',
  'booking.cancel': 'Marcação cancelada',
  'booking.status.done': 'Marcada como realizada',
  'booking.status.no_show': 'Marcada como falta',
  'booking.export': 'Exportação',
  'day.create': 'Datas adicionadas',
  'day.update': 'Horário alterado',
  'day.remove': 'Data removida',
  'slot.block': 'Vaga bloqueada',
  'slot.unblock': 'Vaga desbloqueada',
  'settings.update': 'Configurações alteradas',
  'closure.add': 'Encerramento adicionado',
  'closure.remove': 'Encerramento removido',
  'admin.grant': 'Perfil atribuído',
  'admin.revoke': 'Perfil retirado',
  'retention.anonymize': 'Anonimização automática',
};

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ q?: string; pagina?: string }> }) {
  await requireSuperAdmin();
  const { q, pagina } = await searchParams;
  const page = Math.max(0, Number(pagina ?? 0) || 0);
  const supabase = await createSupabaseServerClient();
  // Lido com a sessão: a RLS só deixa o super-admin ver a auditoria.
  let query = supabase.from('audit_log').select('*').order('created_at', { ascending: false }).range(page * 100, page * 100 + 99);
  const term = q?.replace(/[%,()]/g, ' ').trim();
  if (term) query = query.or(`actor_email.ilike.%${term}%,action.ilike.%${term}%,entity_id.ilike.%${term}%`);
  const { data } = await query;
  const rows = data ?? [];
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Registo de auditoria</h1>
      <form method="get" className="flex flex-wrap items-end gap-3" role="search">
        <Field label="Pesquisar (email, ação)" htmlFor="q"><Input id="q" name="q" defaultValue={q} /></Field>
        <button type="submit" className={buttonVariants({ variant: 'outline' })}>Pesquisar</button>
      </form>
      <Card>
        <CardContent className="overflow-x-auto pt-5 sm:pt-6">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-muted">
              <tr><th scope="col" className="py-2">Quando</th><th scope="col">Quem</th><th scope="col">O quê</th><th scope="col">Detalhes</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100 align-top">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap py-2">{formatLisbon(r.created_at, 'dd/MM/yyyy HH:mm')}</td>
                  <td className="break-all">{r.actor_email}</td>
                  <td>{ACTIONS[r.action] ?? r.action}</td>
                  <td><code className="block max-w-md overflow-hidden text-ellipsis whitespace-pre-wrap break-all text-xs">{JSON.stringify(r.details)}</code></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-4 flex gap-3 text-sm">
            {page > 0 ? <a className="text-brand-strong underline" href={`?pagina=${page - 1}${q ? `&q=${encodeURIComponent(q)}` : ''}`}>← Mais recentes</a> : null}
            {rows.length === 100 ? <a className="text-brand-strong underline" href={`?pagina=${page + 1}${q ? `&q=${encodeURIComponent(q)}` : ''}`}>Mais antigos →</a> : null}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
