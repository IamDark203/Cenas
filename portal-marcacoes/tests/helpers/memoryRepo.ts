/** Repositório em memória para testar os serviços sem base de dados. */
import { AppError } from '@/lib/errors';
import type { Repo } from '@/lib/services/repo';
import { generateSlotTimes } from '@/lib/rules/slots';
import { lisbonToUtc } from '@/lib/rules/time';
import type { Booking, SessionDay } from '@/lib/types';

export function createMemoryRepo() {
  const days: (SessionDay & { removed?: boolean })[] = [];
  const bookings: Booking[] = [];
  const blocked: { day_id: string; start_time: string }[] = [];
  const audit: { action: string }[] = [];
  let seq = 0;
  const id = () => `id-${++seq}`;

  const repo: Repo = {
    async getDay(dayId) {
      return days.find((d) => d.id === dayId && !d.removed) ?? null;
    },
    async listDays(module, from, to) {
      return days.filter((d) => d.module === module && !d.removed && d.date >= from && d.date <= to);
    },
    async findActiveDay(module, date) {
      return days.find((d) => d.module === module && d.date === date && !d.removed) ?? null;
    },
    async insertDays(rows) {
      const created = rows.map((r) => ({ ...r, id: id() }));
      days.push(...created);
      return created;
    },
    async updateDay(dayId, patch) {
      Object.assign(days.find((d) => d.id === dayId) as SessionDay, patch);
    },
    async removeDay(dayId) {
      (days.find((d) => d.id === dayId) as { removed?: boolean }).removed = true;
    },
    async listBlocked(ids) {
      return blocked.filter((b) => ids.includes(b.day_id));
    },
    async setBlocked(dayId, time, isBlocked) {
      if (isBlocked) blocked.push({ day_id: dayId, start_time: time });
    },
    async listClosures() {
      return [];
    },
    async getBooking(bookingId) {
      return bookings.find((b) => b.id === bookingId) ?? null;
    },
    async listBookings(f) {
      return bookings.filter(
        (b) =>
          (!f.dayId || b.day_id === f.dayId) &&
          (!f.email || b.email === f.email) &&
          (!f.status || f.status.includes(b.status)) &&
          (!f.module || f.module.includes(b.module)) &&
          (!f.from || b.slot_date >= f.from) &&
          (!f.to || b.slot_date <= f.to),
      );
    },
    async bookSlot(a) {
      const day = days.find((d) => d.id === a.dayId && !d.removed);
      if (!day) throw new AppError('Data indisponível', 'DAY_NOT_FOUND');
      if (!generateSlotTimes({ startTime: day.start_time, endTime: day.end_time, slotMinutes: day.slot_minutes }).includes(a.time)) {
        throw new AppError('Hora inválida', 'SLOT_INVALID');
      }
      const taken = bookings.filter((b) => b.day_id === a.dayId && b.slot_time === a.time && b.status !== 'cancelled');
      if (taken.length >= day.capacity) throw new AppError('Ocupado', 'FULL');
      const start = lisbonToUtc(day.date, a.time);
      const b: Booking = {
        id: id(), module: day.module, day_id: day.id, user_id: a.userId, email: a.email, full_name: a.fullName,
        slot_date: day.date, slot_time: a.time, starts_at: start.toISOString(),
        ends_at: new Date(start.getTime() + day.slot_minutes * 60000).toISOString(), status: 'confirmed',
        override_reason: a.overrideReason ?? null, created_at: new Date(Date.UTC(2026, 0, 1, 0, 0, seq)).toISOString(),
        created_by: a.actorEmail, cancelled_at: null, cancelled_by: null, cancel_reason: null, reminder_sent_at: null,
      };
      bookings.push(b);
      return b.id;
    },
    async cancelBooking(bookingId, actorEmail, reason) {
      const b = bookings.find((x) => x.id === bookingId);
      if (!b || b.status !== 'confirmed') return false;
      Object.assign(b, { status: 'cancelled', cancelled_by: actorEmail, cancel_reason: reason });
      return true;
    },
    async setBookingStatus(bookingId, status) {
      (bookings.find((b) => b.id === bookingId) as Booking).status = status;
    },
    async markReminderSent(bookingId) {
      (bookings.find((b) => b.id === bookingId) as Booking).reminder_sent_at = new Date().toISOString();
    },
    async audit(e) {
      audit.push(e);
    },
  };
  return { repo, days, bookings, audit };
}
