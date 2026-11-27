'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { toUserMessage } from '@/lib/errors';
import { isTime } from '@/lib/rules/time';
import { actionUser, enforceRateLimit, serviceDeps } from '@/lib/server/context';
import { cancelOwnBooking, createBooking } from '@/lib/services/bookingService';
import type { ActionResult } from '@/lib/types';

const UUID_RE = /^[0-9a-f-]{36}$/i;

export async function createMyBooking(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const dayId = String(formData.get('dayId') ?? '');
  const time = String(formData.get('time') ?? '');
  const fullName = String(formData.get('fullName') ?? '');
  let bookingId: string;
  try {
    if (!UUID_RE.test(dayId) || !isTime(time)) return { ok: false, message: 'Escolhe uma data e uma hora.' };
    const user = await actionUser();
    await enforceRateLimit(`book:${user.id}`, 10, 600);
    const booking = await createBooking(await serviceDeps(), { actor: user, dayId, time, fullName });
    bookingId = booking.id;
  } catch (error) {
    return { ok: false, message: toUserMessage(error) };
  }
  revalidatePath('/');
  redirect(`/marcacoes/${bookingId}?nova=1`);
}

export async function cancelMyBooking(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const id = String(formData.get('bookingId') ?? '');
  try {
    if (!UUID_RE.test(id)) return { ok: false, message: 'Marcação não encontrada.' };
    const user = await actionUser();
    await enforceRateLimit(`cancel:${user.id}`, 20, 600);
    await cancelOwnBooking(await serviceDeps(), user, id);
  } catch (error) {
    return { ok: false, message: toUserMessage(error) };
  }
  revalidatePath('/');
  revalidatePath(`/marcacoes/${id}`);
  return { ok: true, message: 'Marcação desmarcada. A vaga ficou livre para outros colegas e enviámos-te a confirmação por email.' };
}
