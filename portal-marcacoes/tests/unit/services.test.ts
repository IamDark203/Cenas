import { beforeEach, describe, expect, it } from 'vitest';
import type { EmailMessage, Mailer } from '@/lib/email/mailer';
import { cancelOwnBooking, createBooking } from '@/lib/services/bookingService';
import { addSessionDays, removeSessionDay, seriesDates, setSlotBlocked, updateSessionDay } from '@/lib/services/dayService';
import type { ServiceDeps } from '@/lib/services/deps';
import { sendReminders } from '@/lib/services/reminderService';
import { lisbonToUtc } from '@/lib/rules/time';
import { defaultSettings } from '@/lib/settings';
import type { Actor } from '@/lib/types';
import { createMemoryRepo } from '../helpers/memoryRepo';

const settings = defaultSettings({});
const schedule = { startTime: '09:00', endTime: '12:30', slotMinutes: 30, capacity: 1 };
const admin: Actor = { id: 'admin', email: 'massagens@atlascopco.com', roles: ['massage_admin'] };
const medicalAdmin: Actor = { id: 'med', email: 'medico@atlascopco.com', roles: ['medical_admin'] };
const people: Actor[] = ['ana', 'bruno', 'carla'].map((n) => ({ id: n, email: `${n}@atlascopco.com`, roles: [] }));

let sent: EmailMessage[];
let mem: ReturnType<typeof createMemoryRepo>;
let deps: ServiceDeps;
let now: Date;

beforeEach(() => {
  sent = [];
  mem = createMemoryRepo();
  now = lisbonToUtc('2027-03-01', '10:00');
  const mailer: Mailer = { send: async (m) => void sent.push(m) };
  deps = { repo: mem.repo, mailer, settings, appUrl: 'https://portal.test', now: () => now };
});

describe('remover uma data com marcações (cenário 11)', () => {
  it('cancela todas as marcações e envia um email a cada pessoa afetada', async () => {
    await addSessionDays(deps, admin, 'massage', ['2027-03-19'], schedule);
    const day = mem.days[0];
    for (const [i, p] of people.entries()) {
      await createBooking(deps, { actor: p, dayId: day.id, time: ['09:00', '09:30', '10:00'][i], fullName: p.email });
    }
    sent = [];
    const result = await removeSessionDay(deps, admin, day.id);
    expect(result.cancelled).toBe(3);
    expect(mem.bookings.every((b) => b.status === 'cancelled')).toBe(true);
    expect(sent.map((m) => m.to).sort()).toEqual(people.map((p) => p.email).sort());
    expect(sent.every((m) => m.subject.startsWith('Marcação cancelada') && m.ics?.method === 'CANCEL')).toBe(true);
    expect(mem.bookings).toHaveLength(3); // nunca se apagam
    expect(await mem.repo.getDay(day.id)).toBeNull();
  });

  it('um admin de massagens não pode remover datas de consultas', async () => {
    await addSessionDays(deps, medicalAdmin, 'medical', ['2027-03-19'], schedule);
    await expect(removeSessionDay(deps, admin, mem.days[0].id)).rejects.toThrow('Não tens permissão');
  });
});

describe('alterar horários', () => {
  it('cancela e notifica as marcações que deixam de caber no novo horário', async () => {
    await addSessionDays(deps, admin, 'massage', ['2027-03-19'], schedule);
    const day = mem.days[0];
    await createBooking(deps, { actor: people[0], dayId: day.id, time: '09:00', fullName: 'Ana' });
    await createBooking(deps, { actor: people[1], dayId: day.id, time: '12:00', fullName: 'Bruno' });
    sent = [];
    const r = await updateSessionDay(deps, admin, day.id, { ...schedule, endTime: '11:00' });
    expect(r.cancelled).toBe(1);
    expect(sent.map((m) => m.to)).toEqual(['bruno@atlascopco.com']);
  });

  it('bloquear uma vaga ocupada cancela a marcação', async () => {
    await addSessionDays(deps, admin, 'massage', ['2027-03-19'], schedule);
    await createBooking(deps, { actor: people[0], dayId: mem.days[0].id, time: '10:00', fullName: 'Ana' });
    const r = await setSlotBlocked(deps, admin, mem.days[0].id, '10:00', true);
    expect(r.cancelled).toBe(1);
  });
});

describe('fluxo do colaborador', () => {
  it('envia confirmação com .ics e prazo para desmarcar; desmarcar envia confirmação', async () => {
    await addSessionDays(deps, admin, 'massage', ['2027-03-19'], schedule);
    const b = await createBooking(deps, { actor: people[0], dayId: mem.days[0].id, time: '09:00', fullName: 'Ana Silva' });
    expect(sent[0].ics?.content).toContain('DTSTART:20270319T090000Z');
    expect(sent[0].text).toContain('Podes desmarcar até segunda-feira, 15 de março às 23:59');
    await cancelOwnBooking(deps, people[0], b.id);
    expect(sent[1].subject).toMatch(/^Marcação desmarcada/);
  });

  it('não permite marcar fora de prazo (servidor)', async () => {
    await addSessionDays(deps, admin, 'massage', ['2027-03-04'], schedule);
    await expect(
      createBooking(deps, { actor: people[0], dayId: mem.days[0].id, time: '09:00', fullName: 'Ana' }),
    ).rejects.toThrow('Fora de prazo');
  });

  it('não permite desmarcar depois do prazo nem marcações de outra pessoa', async () => {
    await addSessionDays(deps, admin, 'massage', ['2027-03-12'], schedule);
    const b = await createBooking(deps, { actor: people[0], dayId: mem.days[0].id, time: '09:00', fullName: 'Ana' });
    await expect(cancelOwnBooking(deps, people[1], b.id)).rejects.toThrow('Marcação não encontrada');
    now = lisbonToUtc('2027-03-09', '08:00');
    await expect(cancelOwnBooking(deps, people[0], b.id)).rejects.toThrow('O prazo para desmarcar terminou');
  });

  it('aplica a rotação no servidor com a mensagem explicativa', async () => {
    await addSessionDays(deps, admin, 'massage', ['2027-03-19', '2027-04-02'], schedule);
    await createBooking(deps, { actor: people[0], dayId: mem.days[0].id, time: '09:00', fullName: 'Ana' });
    await expect(
      createBooking(deps, { actor: people[0], dayId: mem.days[1].id, time: '09:00', fullName: 'Ana' }),
    ).rejects.toThrow('Já tens uma massagem marcada em março');
  });

  it('só o super-admin pode abrir exceções', async () => {
    await addSessionDays(deps, admin, 'massage', ['2027-03-19'], schedule);
    await expect(
      createBooking(deps, { actor: admin, dayId: mem.days[0].id, time: '09:00', fullName: 'Ana Silva', onBehalfOf: { email: 'ana@atlascopco.com', userId: null }, overrideReason: 'x' }),
    ).rejects.toThrow('Só o super-admin');
  });
});

describe('lembretes', () => {
  it('na sexta envia os lembretes das marcações de segunda (1 dia útil antes)', async () => {
    await addSessionDays(deps, admin, 'massage', ['2027-03-22', '2027-03-23'], schedule);
    now = lisbonToUtc('2027-03-01', '10:00');
    await createBooking(deps, { actor: people[0], dayId: mem.days[0].id, time: '09:00', fullName: 'Ana' });
    await createBooking(deps, { actor: people[1], dayId: mem.days[1].id, time: '09:00', fullName: 'Bruno' });
    sent = [];
    now = lisbonToUtc('2027-03-19', '09:00'); // sexta
    expect(await sendReminders(deps)).toEqual({ sent: 1 });
    expect(sent[0].to).toBe('ana@atlascopco.com');
    expect(await sendReminders(deps)).toEqual({ sent: 0 }); // não repete
  });
});

describe('séries de datas', () => {
  it('todas as terças de janeiro a março', () => {
    const dates = seriesDates('2027-01-01', '2027-03-31', [2]);
    expect(dates[0]).toBe('2027-01-05');
    expect(dates).toHaveLength(13);
  });
});
