'use client';

import { cancelMyBooking } from '@/app/actions/booking';
import { ActionForm } from '@/components/ui/action-form';
import { SubmitButton } from '@/components/ui/submit-button';

export function CancelButton({ bookingId, allowed, blockedMessage, label }: { bookingId: string; allowed: boolean; blockedMessage?: string; label: string }) {
  if (!allowed) {
    return (
      <div className="space-y-1">
        <button type="button" disabled aria-describedby={`prazo-${bookingId}`} className="h-9 cursor-not-allowed rounded-md border border-slate-200 bg-slate-100 px-3 text-sm font-semibold text-slate-600">
          Desmarcar
        </button>
        <p id={`prazo-${bookingId}`} className="text-xs text-muted">{blockedMessage}</p>
      </div>
    );
  }
  return (
    <ActionForm action={cancelMyBooking} confirmMessage={`Queres mesmo desmarcar ${label}?`}>
      <input type="hidden" name="bookingId" value={bookingId} />
      <SubmitButton variant="outline" size="sm" pendingText="A desmarcar…">Desmarcar</SubmitButton>
    </ActionForm>
  );
}
