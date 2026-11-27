'use client';

import { adminBookingStatusAction } from '@/app/actions/admin';
import { ActionForm } from '@/components/ui/action-form';
import { SubmitButton } from '@/components/ui/submit-button';
import type { BookingStatus } from '@/lib/types';

export function BookingRowActions({ id, status, isPast }: { id: string; status: BookingStatus; isPast: boolean }) {
  if (status === 'cancelled') return null;
  return (
    <div className="flex flex-wrap gap-1">
      {status === 'confirmed' ? (
        <ActionForm action={adminBookingStatusAction} confirmMessage="Cancelar esta marcação e avisar o colaborador por email?">
          <input type="hidden" name="bookingId" value={id} />
          <input type="hidden" name="op" value="cancel" />
          <SubmitButton size="sm" variant="outline">Cancelar</SubmitButton>
        </ActionForm>
      ) : null}
      {isPast || status !== 'confirmed' ? (
        <>
          {status !== 'done' ? (
            <ActionForm action={adminBookingStatusAction}>
              <input type="hidden" name="bookingId" value={id} />
              <input type="hidden" name="op" value="done" />
              <SubmitButton size="sm" variant="secondary">Realizada</SubmitButton>
            </ActionForm>
          ) : null}
          {status !== 'no_show' ? (
            <ActionForm action={adminBookingStatusAction}>
              <input type="hidden" name="bookingId" value={id} />
              <input type="hidden" name="op" value="no_show" />
              <SubmitButton size="sm" variant="secondary">Falta</SubmitButton>
            </ActionForm>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
