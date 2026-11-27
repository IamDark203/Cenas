'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { actionUser } from '@/lib/server/context';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { ActionResult } from '@/lib/types';

function cleanName(value: FormDataEntryValue | null): string | null {
  const name = String(value ?? '').replace(/\s+/g, ' ').trim();
  return name.length >= 3 && name.length <= 120 && name.includes(' ') ? name : null;
}

async function save(formData: FormData): Promise<ActionResult> {
  const user = await actionUser();
  const name = cleanName(formData.get('fullName'));
  if (!name) return { ok: false, message: 'Indica o teu nome completo (nome e apelido).' };
  // Usa o cliente com sessão: a RLS só permite editar o próprio perfil.
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from('profiles').update({ full_name: name, updated_at: new Date().toISOString() }).eq('id', user.id);
  if (error) return { ok: false, message: 'Não foi possível guardar o nome. Tenta novamente.' };
  revalidatePath('/', 'layout');
  return { ok: true, message: 'Nome guardado.' };
}

export async function saveProfile(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  try {
    return await save(formData);
  } catch {
    return { ok: false, message: 'A tua sessão terminou. Entra novamente.' };
  }
}

export async function completeOnboarding(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const result = await saveProfile(null, formData);
  if (!result.ok) return result;
  redirect('/');
}
