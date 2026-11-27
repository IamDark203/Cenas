import { addAdminAction, removeAdminAction } from '@/app/actions/admin';
import { ActionForm } from '@/components/ui/action-form';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input, Select } from '@/components/ui/form';
import { SubmitButton } from '@/components/ui/submit-button';
import { requireSuperAdmin } from '@/lib/server/context';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { type AdminRole, ROLE_LABEL } from '@/lib/types';

export const metadata = { title: 'Administradores' };

export default async function AdminsPage() {
  await requireSuperAdmin();
  const { data } = await supabaseAdmin().from('admin_roles').select('email, role, created_at').order('email');
  const rows = (data ?? []) as { email: string; role: AdminRole }[];
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Administradores</h1>
      <Card>
        <CardHeader><CardTitle>Atribuir perfil</CardTitle></CardHeader>
        <CardContent>
          <ActionForm action={addAdminAction} className="grid gap-3 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
            <Field label="Email" htmlFor="a-email"><Input id="a-email" name="email" type="email" required /></Field>
            <Field label="Perfil" htmlFor="a-role">
              <Select id="a-role" name="role">
                {Object.entries(ROLE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </Select>
            </Field>
            <SubmitButton>Atribuir</SubmitButton>
          </ActionForm>
          <p className="mt-3 text-sm text-muted">O perfil fica ativo assim que a pessoa entrar no portal com esse email.</p>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="pt-5 sm:pt-6">
          <ul className="divide-y divide-slate-100">
            {rows.map((r) => (
              <li key={`${r.email}-${r.role}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span><strong>{r.email}</strong> — {ROLE_LABEL[r.role]}</span>
                <ActionForm action={removeAdminAction} confirmMessage={`Retirar o perfil ${ROLE_LABEL[r.role]} a ${r.email}?`}>
                  <input type="hidden" name="email" value={r.email} />
                  <input type="hidden" name="role" value={r.role} />
                  <SubmitButton size="sm" variant="ghost">Retirar</SubmitButton>
                </ActionForm>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
