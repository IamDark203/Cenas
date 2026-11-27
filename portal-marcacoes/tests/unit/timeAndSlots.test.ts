import { describe, expect, it } from 'vitest';
import { generateSlotTimes } from '@/lib/rules/slots';
import { addMonths, endOfLisbonDay, formatLisbon, lisbonToUtc, toDateKey } from '@/lib/rules/time';
import { domainRejectedMessage, isAllowedEmail } from '@/lib/rules/email';

describe('vagas', () => {
  it('09:00–12:30 em sessões de 30 minutos dá 7 vagas', () => {
    expect(generateSlotTimes({ startTime: '09:00', endTime: '12:30', slotMinutes: 30 })).toEqual([
      '09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00',
    ]);
  });
  it('não cria vagas que terminem depois da hora de fim', () => {
    expect(generateSlotTimes({ startTime: '09:00', endTime: '10:15', slotMinutes: 30 })).toEqual(['09:00', '09:30']);
  });
});

describe('mudança de hora em Lisboa (cenário 12)', () => {
  it('fim de março: 09:00 é 09:00 UTC antes e 08:00 UTC depois da mudança', () => {
    expect(lisbonToUtc('2026-03-27', '09:00').toISOString()).toBe('2026-03-27T09:00:00.000Z');
    expect(lisbonToUtc('2026-03-30', '09:00').toISOString()).toBe('2026-03-30T08:00:00.000Z');
    expect(formatLisbon(lisbonToUtc('2026-03-30', '09:00'), 'HH:mm')).toBe('09:00');
    expect(formatLisbon(lisbonToUtc('2026-03-29', '12:00'), 'HH:mm')).toBe('12:00');
  });
  it('fim de outubro: 09:00 é 08:00 UTC antes e 09:00 UTC depois da mudança', () => {
    expect(lisbonToUtc('2026-10-23', '09:00').toISOString()).toBe('2026-10-23T08:00:00.000Z');
    expect(lisbonToUtc('2026-10-26', '09:00').toISOString()).toBe('2026-10-26T09:00:00.000Z');
    expect(formatLisbon(lisbonToUtc('2026-10-26', '11:30'), 'HH:mm')).toBe('11:30');
  });
  it('o fim do dia fica no próprio dia em Lisboa, também nos dias da mudança', () => {
    for (const d of ['2026-03-29', '2026-10-25', '2026-07-15', '2026-12-15']) {
      expect(toDateKey(endOfLisbonDay(d))).toBe(d);
    }
    expect(endOfLisbonDay('2026-07-15').toISOString()).toBe('2026-07-15T22:59:59.999Z');
  });
  it('soma de meses ajusta ao fim do mês', () => {
    expect(addMonths('2026-11-27', 3)).toBe('2027-02-27');
    expect(addMonths('2026-11-30', 3)).toBe('2027-02-28');
  });
});

describe('domínios autorizados (cenário 9)', () => {
  const domains = ['external.atlascopco.com', 'atlascopco.com'];
  it('aceita os domínios corporativos', () => {
    expect(isAllowedEmail('Ana.Silva@AtlasCopco.com', domains)).toBe(true);
    expect(isAllowedEmail('joao@external.atlascopco.com', domains)).toBe(true);
  });
  it('recusa outros domínios e imitações', () => {
    expect(isAllowedEmail('alguem@gmail.com', domains)).toBe(false);
    expect(isAllowedEmail('x@fakeatlascopco.com', domains)).toBe(false);
    expect(isAllowedEmail('x@atlascopco.com.evil.pt', domains)).toBe(false);
    expect(isAllowedEmail('sem-arroba', domains)).toBe(false);
  });
  it('mostra a mensagem de recusa com o nome da empresa', () => {
    expect(domainRejectedMessage('Atlas Copco')).toBe('Este portal está disponível apenas para colaboradores de Atlas Copco.');
  });
});
