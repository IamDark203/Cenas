import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Alert } from '@/components/ui/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getCurrentUser, getSettings } from '@/lib/server/context';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Entrar' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; erro?: string }> }) {
  const [{ next, erro }, user, settings] = await Promise.all([searchParams, getCurrentUser(), getSettings()]);
  if (user) redirect('/');
  return (
    <div className="mx-auto max-w-md">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Entrar</CardTitle>
          <CardDescription>
            Marca massagens e consultas médicas. Indica o teu email de {settings.companyName} e enviamos-te um código. Não precisas de palavra-passe.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {erro === 'link' ? <Alert variant="error">O link expirou ou já foi usado. Pede um novo código.</Alert> : null}
          <LoginForm next={next ?? '/'} domains={settings.allowedDomains} />
        </CardContent>
      </Card>
    </div>
  );
}
