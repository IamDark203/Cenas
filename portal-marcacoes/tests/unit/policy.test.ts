import { describe, expect, it } from 'vitest';
import { checkBookingDate, checkCancel, checkRotation, evaluateDay, type PolicyContext } from '@/lib/rules/policy';
import { defaultSettings } from '@/lib/settings';
import { lisbonToUtc } from '@/lib/rules/time';

const settings = defaultSettings({});

function ctx(now: Date, extra: Partial<PolicyContext> = {}): PolicyContext {
  return {
    module: 'massage',
    now,
    settings,
    extraClosures: [],
    rotationMonths: [],
    futureMedicalCount: 0,
    ...extra,
  };
}

describe('massagens: prazo de 4 dias úteis (cenários 2 e 3)', () => {
  // Massagem na sexta 12/3/2027 → limite segunda 8/3 às 23:59 (Lisboa)
  it('permite marcar até segunda às 23:59', () => {
    expect(checkBookingDate(ctx(lisbonToUtc('2027-03-08', '23:58')), '2027-03-12').ok).toBe(true);
  });

  it('recusa marcar com menos de 4 dias úteis', () => {
    const r = checkBookingDate(ctx(lisbonToUtc('2027-03-09', '00:00')), '2027-03-12');
    expect(r).toMatchObject({ ok: false, reason: 'past_deadline' });
  });

  it('recusa desmarcar depois do prazo, com a mensagem de contacto', () => {
    const ok = checkCancel('massage', '2027-03-12', lisbonToUtc('2027-03-08', '20:00'), settings, []);
    expect(ok.ok).toBe(true);
    const late = checkCancel('massage', '2027-03-12', lisbonToUtc('2027-03-09', '08:00'), settings, []);
    expect(late.ok).toBe(false);
    if (!late.ok) {
      expect(late.message).toBe(
        `O prazo para desmarcar terminou. Contacta ${settings.contactEmail} se não puderes comparecer.`,
      );
    }
  });
});

describe('janela de 3 meses (cenário 4)', () => {
  const now = lisbonToUtc('2026-11-27', '10:00');
  it('a 27 de novembro pode marcar-se até 27 de fevereiro', () => {
    expect(checkBookingDate(ctx(now), '2027-02-26').ok).toBe(true); // sexta
  });
  it('recusa datas para além de 3 meses', () => {
    expect(checkBookingDate(ctx(now), '2027-03-01')).toMatchObject({ ok: false, reason: 'beyond_window' });
  });
});

describe('rotação mensal (cenários 5 e 6)', () => {
  const march = ['2027-03'];
  it('com massagem em março bloqueia fevereiro, abril e um segundo março', () => {
    for (const m of ['2027-02', '2027-03', '2027-04']) {
      expect(checkRotation(m, march)).toMatchObject({ ok: false, reason: 'rotation' });
    }
  });
  it('permite janeiro e maio', () => {
    expect(checkRotation('2027-01', march).ok).toBe(true);
    expect(checkRotation('2027-05', march).ok).toBe(true);
  });
  it('explica o motivo em português', () => {
    const r = checkRotation('2027-04', march);
    expect(!r.ok && r.message).toBe(
      'Já tens uma massagem marcada em março. Para dar lugar a outros colegas, só podes voltar a marcar a partir de maio.',
    );
  });
  it('depois de cancelar março (não conta), fevereiro e abril ficam livres', () => {
    expect(checkRotation('2027-02', []).ok).toBe(true);
    expect(checkRotation('2027-04', []).ok).toBe(true);
  });
  it('funciona na passagem de ano (dezembro bloqueia janeiro)', () => {
    expect(checkRotation('2027-01', ['2026-12']).ok).toBe(false);
  });
  it('é aplicada pelo checkBookingDate e pode ser desligada', () => {
    const now = lisbonToUtc('2027-01-04', '10:00');
    expect(checkBookingDate(ctx(now, { rotationMonths: march }), '2027-02-19').ok).toBe(false);
    const off = { ...settings, massage: { ...settings.massage, rotationEnabled: false } };
    expect(checkBookingDate(ctx(now, { rotationMonths: march, settings: off }), '2027-02-19').ok).toBe(true);
  });
});

describe('consultas: 2 dias de antecedência (cenário 8)', () => {
  const medical = (now: Date) => ctx(now, { module: 'medical' });
  it('permite marcar até ao fim do dia 8 para uma consulta no dia 10', () => {
    expect(checkBookingDate(medical(lisbonToUtc('2027-03-08', '23:30')), '2027-03-10').ok).toBe(true);
  });
  it('recusa com menos de 2 dias', () => {
    expect(checkBookingDate(medical(lisbonToUtc('2027-03-09', '09:00')), '2027-03-10')).toMatchObject({
      ok: false,
      reason: 'past_deadline',
    });
  });
  it('não aplica a regra de rotação às consultas', () => {
    expect(checkBookingDate(ctx(lisbonToUtc('2027-03-01', '09:00'), { module: 'medical', rotationMonths: ['2027-03'] }), '2027-03-10').ok).toBe(true);
  });
  it('respeita o limite opcional de consultas futuras', () => {
    const s = { ...settings, medical: { ...settings.medical, maxFutureBookings: 1 } };
    const r = checkBookingDate(ctx(lisbonToUtc('2027-03-01', '09:00'), { module: 'medical', settings: s, futureMedicalCount: 1 }), '2027-03-10');
    expect(r).toMatchObject({ ok: false, reason: 'limit' });
  });
});

describe('estado dos dias no calendário', () => {
  const now = lisbonToUtc('2027-03-01', '09:00');
  it('distingue sem sessões, esgotado e disponível', () => {
    expect(evaluateDay(ctx(now), '2027-03-19', { hasSessions: false, freeSlots: 0 })).toMatchObject({ reason: 'no_sessions' });
    expect(evaluateDay(ctx(now), '2027-03-19', { hasSessions: true, freeSlots: 0 })).toMatchObject({ reason: 'full' });
    expect(evaluateDay(ctx(now), '2027-03-19', { hasSessions: true, freeSlots: 3 }).ok).toBe(true);
  });
});
