import { describe, expect, it } from 'vitest';
import { businessDayDeadline, calendarDayDeadline, nthBusinessDayBefore } from '@/lib/rules/businessDays';
import { buildClosedDays, easterSunday, portugueseHolidays } from '@/lib/rules/holidays';
import { formatLisbon, toDateKey } from '@/lib/rules/time';

const deadlineDay = (d: Date) => toDateKey(d);

describe('feriados (cenário 1)', () => {
  it('calcula a Páscoa móvel corretamente', () => {
    expect(easterSunday(2024)).toBe('2024-03-31');
    expect(easterSunday(2025)).toBe('2025-04-20');
    expect(easterSunday(2026)).toBe('2026-04-05');
    expect(easterSunday(2027)).toBe('2027-03-28');
    expect(easterSunday(2028)).toBe('2028-04-16');
  });

  it('inclui Sexta-feira Santa, Corpo de Deus e o 7 de junho (Oeiras)', () => {
    const dates = portugueseHolidays(2026).map((h) => h.date);
    expect(dates).toContain('2026-04-03'); // Sexta-feira Santa
    expect(dates).toContain('2026-06-04'); // Corpo de Deus
    expect(dates).toContain('2026-06-07'); // Oeiras
    expect(dates).toContain('2026-12-01');
    expect(dates).toHaveLength(14);
  });
});

describe('dias úteis (cenário 1)', () => {
  it('sexta-feira sem feriados na semana → limite é a segunda-feira às 23:59', () => {
    const deadline = businessDayDeadline('2027-03-12', 4);
    expect(deadlineDay(deadline)).toBe('2027-03-08');
    expect(formatLisbon(deadline, 'HH:mm')).toBe('23:59');
  });

  it('se a quarta-feira for feriado, o limite passa para a sexta-feira anterior', () => {
    const deadline = businessDayDeadline('2027-03-12', 4, ['2027-03-10']);
    expect(deadlineDay(deadline)).toBe('2027-03-05');
  });

  it('salta a Sexta-feira Santa (Páscoa móvel)', () => {
    // Terça 7/4/2026: seg 6 (1), sex 3 é Sexta-feira Santa, qui 2 (2), qua 1 (3), ter 31/3 (4)
    expect(deadlineDay(businessDayDeadline('2026-04-07', 4))).toBe('2026-03-31');
  });

  it('salta o 7 de junho de Oeiras e o 10 de junho', () => {
    // Sexta 11/6/2027: qui 10 feriado, qua 9 (1), ter 8 (2), seg 7 Oeiras, sex 4 (3), qui 3 (4)
    expect(deadlineDay(businessDayDeadline('2027-06-11', 4))).toBe('2027-06-03');
  });

  it('salta fins de semana', () => {
    const closed = buildClosedDays([2027]);
    expect(nthBusinessDayBefore('2027-03-15', 1, closed)).toBe('2027-03-12'); // seg → sex
  });

  it('conta através da passagem de ano', () => {
    // Segunda 4/1/2027: sex 1/1 feriado, qui 31/12 (1), qua 30 (2), ter 29 (3), seg 28 (4)
    expect(deadlineDay(businessDayDeadline('2027-01-04', 4))).toBe('2026-12-28');
  });

  it('prazo em dias de calendário: consulta no dia 10 → até ao fim do dia 8', () => {
    const d = calendarDayDeadline('2027-03-10', 2);
    expect(deadlineDay(d)).toBe('2027-03-08');
    expect(formatLisbon(d, 'HH:mm')).toBe('23:59');
  });
});
