import type { Metadata } from 'next';
import { saveProfile } from '@/app/actions/profile';
import { ActionForm } from '@/components/ui/action-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/form';
import { SubmitButton } from '@/components/ui/submit-button';
import { requireUser } from '@/lib/server/context';
import { ROLE_LABEL } from '@/lib/types';

export const metadata: Metadata = { title: 'Perfil' };

export default async function ProfilePage() {
  const user = await requireUser();
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="mb-6 text-2xl font-bold">O meu perfil</h1>
      <Card>
        <CardHeader>
          <CardTitle>Dados pessoais</CardTitle>
          <CardDescription>O email é o teu identificador e não pode ser alterado.</CardDescription>
        </CardHeader>
        <CardContent>
          <ActionForm action={saveProfile} className="space-y-4">
            <Field label="Email" htmlFor="email">
              <Input id="email" value={user.email} disabled readOnly />
            </Field>
            <Field label="Nome completo" htmlFor="fullName">
              <Input id="fullName" name="fullName" defaultValue={user.fullName ?? ''} autoComplete="name" required minLength={3} maxLength={120} />
            </Field>
            {user.roles.length > 0 ? (
              <p className="text-sm text-muted">Perfis: {user.roles.map((r) => ROLE_LABEL[r]).join(', ')}</p>
            ) : null}
            <SubmitButton>Guardar</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>
    </div>
  );
}
