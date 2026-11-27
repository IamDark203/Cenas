'use server';

import { redirect } from 'next/navigation';
import { env } from '@/lib/env';
import { toUserMessage } from '@/lib/errors';
import { domainRejectedMessage, isAllowedEmail, isValidEmailFormat, normalizeEmail } from '@/lib/rules/email';
import { bootstrapAdmin, clientIp, enforceRateLimit, getSettings } from '@/lib/server/context';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { ActionResult } from '@/lib/types';

export type LoginState = ActionResult<{ email: string }> | null;

export async function requestCode(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = normalizeEmail(String(formData.get('email') ?? ''));
  try {
    if (!isValidEmailFormat(email)) return { ok: false, message: 'Indica um endereço de email válido.' };
    const settings = await getSettings();
    if (!isAllowedEmail(email, settings.allowedDomains)) {
      return { ok: false, message: domainRejectedMessage(settings.companyName) };
    }
    const ip = await clientIp();
    await enforceRateLimit(`login:ip:${ip}`, 20, 900);
    await enforceRateLimit(`login:email:${email}`, 5, 900);

    const next = String(formData.get('next') ?? '/');
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: true,
        emailRedirectTo: `${env.appUrl}/auth/confirm?next=${encodeURIComponent(next.startsWith('/') ? next : '/')}`,
      },
    });
    if (error) {
      console.error('[auth] signInWithOtp', error.message);
      if (error.status === 429) return { ok: false, message: 'Pediste vários códigos seguidos. Aguarda um minuto e tenta novamente.' };
      return { ok: false, message: 'Não foi possível enviar o código. Tenta novamente dentro de momentos.' };
    }
    return { ok: true, message: `Enviámos um código de 6 dígitos para ${email}.`, data: { email } };
  } catch (error) {
    return { ok: false, message: toUserMessage(error) };
  }
}

export async function verifyCode(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = normalizeEmail(String(formData.get('email') ?? ''));
  const token = String(formData.get('token') ?? '').replace(/\s/g, '');
  const next = String(formData.get('next') ?? '/');
  try {
    if (!/^\d{6}$/.test(token)) return { ok: false, message: 'O código tem 6 dígitos.', data: { email } };
    await enforceRateLimit(`verify:${email}`, 10, 900);
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
    if (error) return { ok: false, message: 'Código inválido ou expirado. Confirma o código ou pede um novo.', data: { email } };
    await bootstrapAdmin(email);
  } catch (error) {
    return { ok: false, message: toUserMessage(error), data: { email } };
  }
  redirect(next.startsWith('/') && !next.startsWith('//') ? next : '/');
}

export async function signOut(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect('/login');
}
