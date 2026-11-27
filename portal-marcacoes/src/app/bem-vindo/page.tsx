import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { completeOnboarding } from '@/app/actions/profile';
import { ActionForm } from '@/components/ui/action-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/form';
import { SubmitButton } from '@/components/ui/submit-button';
import { requireUser } from '@/lib/server/context';

export const metadata: Metadata = { title: 'Bem-vindo' };

export default async function WelcomePage() {
  const user = await requireUser({ allowMissingName: true });
  if (user.fullName) redirect('/');
  return (
    <div className="mx-auto max-w-md">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Bem-vindo!</CardTitle>
          <CardDescription>Antes de começar, indica o teu nome completo. Podes alterá-lo mais tarde no teu perfil.</CardDescription>
        </CardHeader>
        <CardContent>
          <ActionForm action={completeOnboarding} className="space-y-4">
            <Field label="Nome completo" htmlFor="fullName">
              <Input id="fullName" name="fullName" autoComplete="name" required minLength={3} maxLength={120} autoFocus />
            </Field>
            <p className="text-sm text-muted">Email: {user.email}</p>
            <SubmitButton className="w-full">Continuar</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>
    </div>
  );
}
