'use client';

import { useActionState, useState } from 'react';
import { type LoginState, requestCode, verifyCode } from '@/app/actions/auth';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/form';
import { SubmitButton } from '@/components/ui/submit-button';

export function LoginForm({ next, domains }: { next: string; domains: string[] }) {
  const [requestState, requestAction] = useActionState<LoginState, FormData>(requestCode, null);
  const [verifyState, verifyAction] = useActionState<LoginState, FormData>(verifyCode, null);
  const [changeEmail, setChangeEmail] = useState(false);
  const sentTo = requestState?.ok && !changeEmail ? requestState.data?.email : undefined;

  if (sentTo) {
    return (
      <form action={verifyAction} className="space-y-4" key={sentTo}>
        <Alert variant="success">
          {requestState?.message} Também podes entrar pelo link que está no mesmo email.
        </Alert>
        <input type="hidden" name="email" value={sentTo} />
        <input type="hidden" name="next" value={next} />
        <Field label="Código de 6 dígitos" htmlFor="token">
          <Input
            id="token"
            name="token"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            autoFocus
            className="text-center text-2xl tracking-[0.5em]"
            aria-describedby={verifyState && !verifyState.ok ? 'token-erro' : undefined}
          />
        </Field>
        {verifyState && !verifyState.ok ? (
          <div id="token-erro">
            <Alert variant="error">{verifyState.message}</Alert>
          </div>
        ) : null}
        <SubmitButton className="w-full" pendingText="A verificar…">Entrar</SubmitButton>
        <Button type="button" variant="link" onClick={() => setChangeEmail(true)}>
          Usar outro email ou pedir novo código
        </Button>
      </form>
    );
  }

  return (
    <form action={(fd) => { setChangeEmail(false); requestAction(fd); }} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <Field label="Email corporativo" htmlFor="email" hint={`Domínios aceites: ${domains.map((d) => `@${d}`).join(', ')}`}>
        <Input id="email" name="email" type="email" autoComplete="email" required autoFocus placeholder="nome.apelido@atlascopco.com" />
      </Field>
      {requestState && !requestState.ok ? <Alert variant="error">{requestState.message}</Alert> : null}
      <SubmitButton className="w-full" pendingText="A enviar…">Receber código</SubmitButton>
    </form>
  );
}
