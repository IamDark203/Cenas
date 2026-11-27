'use client';
/**
 * Formulário ligado a uma Server Action que devolve { ok, message }.
 * Mostra a mensagem num alerta acessível e pede confirmação quando a ação o exige.
 */
import { useActionState } from 'react';
import type { ActionResult } from '@/lib/types';
import { Alert } from './alert';

export type FormAction = (prev: ActionResult | null, formData: FormData) => Promise<ActionResult>;

export function ActionForm({
  action,
  children,
  className,
  confirmMessage,
}: {
  action: FormAction;
  children: React.ReactNode;
  className?: string;
  confirmMessage?: string;
}) {
  const [state, formAction] = useActionState(action, null);
  return (
    <form
      action={formAction}
      className={className}
      onSubmit={(e) => {
        if (confirmMessage && !window.confirm(confirmMessage)) e.preventDefault();
      }}
    >
      {children}
      {state?.message ? (
        <Alert variant={state.ok ? 'success' : 'error'} className="mt-3">
          {state.message}
        </Alert>
      ) : null}
    </form>
  );
}
