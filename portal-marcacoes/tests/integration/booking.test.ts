import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { book, createDay, createTestDatabase, createUser, hasDb } from './db';

describe.skipIf(!hasDb)('book_slot: integridade na base de dados', () => {
  let pool: pg.Pool;
  let url: string;

  beforeAll(async () => {
    url = await createTestDatabase('portal_test_booking');
    pool = new pg.Pool({ connectionString: url, max: 10 });
  });
  afterAll(async () => pool?.end());

  it('regra de rotação: março bloqueia fevereiro, abril e um 2.º março; janeiro e maio são permitidos (cenário 5)', async () => {
    const email = 'ana@atlascopco.com';
    const user = await createUser(pool, email);
    const days = {
      jan: await createDay(pool, 'massage', '2027-01-15'),
      feb: await createDay(pool, 'massage', '2027-02-26'),
      mar: await createDay(pool, 'massage', '2027-03-12'),
      mar2: await createDay(pool, 'massage', '2027-03-19'),
      apr: await createDay(pool, 'massage', '2027-04-02'),
      may: await createDay(pool, 'massage', '2027-05-07'),
    };
    const marchId = await book(pool, { userId: user, email, dayId: days.mar, time: '09:00' });
    for (const d of [days.feb, days.mar2, days.apr]) {
      await expect(book(pool, { userId: user, email, dayId: d, time: '09:00' })).rejects.toThrow('ROTATION');
    }
    // Janeiro e maio não são adjacentes a março. (Marcados separadamente: entre si também não colidem.)
    const janId = await book(pool, { userId: user, email, dayId: days.jan, time: '09:00' });
    const mayId = await book(pool, { userId: user, email, dayId: days.may, time: '09:00' });
    expect(janId).toBeTruthy();
    expect(mayId).toBeTruthy();

    // Cenário 6: depois de cancelar março, fevereiro já é possível (janeiro não, por ser adjacente).
    await pool.query('select public.cancel_booking($1, $2)', [marchId, email]);
    await pool.query("update public.bookings set status = 'cancelled' where id = $1", [janId]);
    await expect(book(pool, { userId: user, email, dayId: days.feb, time: '09:30' })).resolves.toBeTruthy();
  });

  it('depois de cancelar março, abril fica livre (cenário 6)', async () => {
    const email = 'rui@atlascopco.com';
    const user = await createUser(pool, email);
    const mar = await createDay(pool, 'massage', '2027-03-05');
    const apr = await createDay(pool, 'massage', '2027-04-09');
    const id = await book(pool, { userId: user, email, dayId: mar, time: '10:00' });
    await expect(book(pool, { userId: user, email, dayId: apr, time: '10:00' })).rejects.toThrow('ROTATION');
    await pool.query('select public.cancel_booking($1, $2)', [id, email]);
    await expect(book(pool, { userId: user, email, dayId: apr, time: '10:00' })).resolves.toBeTruthy();
  });

  it('as marcações "realizada" e "falta" também contam para a rotação', async () => {
    const email = 'falta@atlascopco.com';
    const user = await createUser(pool, email);
    const jun = await createDay(pool, 'massage', '2027-06-04');
    const jul = await createDay(pool, 'massage', '2027-07-02');
    const id = await book(pool, { userId: user, email, dayId: jun, time: '09:00' });
    await pool.query("update public.bookings set status = 'no_show' where id = $1", [id]);
    await expect(book(pool, { userId: user, email, dayId: jul, time: '09:00' })).rejects.toThrow('ROTATION');
  });

  it('o super-admin pode abrir uma exceção (override) com motivo registado', async () => {
    const email = 'excecao@atlascopco.com';
    const user = await createUser(pool, email);
    const a = await createDay(pool, 'massage', '2027-08-06');
    const b = await createDay(pool, 'massage', '2027-09-03');
    await book(pool, { userId: user, email, dayId: a, time: '09:00' });
    const id = await book(pool, { userId: user, email, dayId: b, time: '09:00', override: 'Indicação médica' });
    const { rows } = await pool.query(
      "select details->>'override_reason' as reason from public.audit_log where entity_id = $1 and action = 'booking.override'",
      [id],
    );
    expect(rows[0].reason).toBe('Indicação médica');
  });

  it('a rotação pode ser desligada nas configurações', async () => {
    await pool.query(`update public.app_settings set data = '{"massage":{"rotationEnabled":false}}'`);
    const email = 'semrotacao@atlascopco.com';
    const user = await createUser(pool, email);
    const a = await createDay(pool, 'massage', '2027-10-01');
    const b = await createDay(pool, 'massage', '2027-11-05');
    await book(pool, { userId: user, email, dayId: a, time: '09:00' });
    await expect(book(pool, { userId: user, email, dayId: b, time: '09:00' })).resolves.toBeTruthy();
    await pool.query(`update public.app_settings set data = '{}'`);
  });

  it('dois pedidos simultâneos para a última vaga: só um tem sucesso (cenário 7)', async () => {
    const day = await createDay(pool, 'massage', '2027-12-03', { capacity: 1 });
    const emails = Array.from({ length: 6 }, (_, i) => `concorrente${i}@atlascopco.com`);
    const users = await Promise.all(emails.map((e) => createUser(pool, e)));
    const results = await Promise.allSettled(
      emails.map((email, i) => book(pool, { userId: users[i], email, dayId: day, time: '11:00' })),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const failures = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(failures).toHaveLength(5);
    for (const f of failures) expect(String(f.reason.message)).toBe('FULL');
    const { rows } = await pool.query(
      "select count(*)::int as n from public.bookings where day_id = $1 and status = 'confirmed'",
      [day],
    );
    expect(rows[0].n).toBe(1);
  });

  it('o mesmo colaborador em dois pedidos simultâneos para meses adjacentes só fica com um', async () => {
    const email = 'duplo@atlascopco.com';
    const user = await createUser(pool, email);
    const a = await createDay(pool, 'massage', '2028-01-07');
    const b = await createDay(pool, 'massage', '2028-02-04');
    const r = await Promise.allSettled([
      book(pool, { userId: user, email, dayId: a, time: '09:00' }),
      book(pool, { userId: user, email, dayId: b, time: '09:00' }),
    ]);
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
  });

  it('respeita a capacidade configurada e as vagas bloqueadas', async () => {
    const day = await createDay(pool, 'medical', '2027-03-10', { capacity: 2, start: '09:00', end: '10:00' });
    await pool.query("insert into public.blocked_slots (day_id, start_time) values ($1, '09:30')", [day]);
    const emails = ['c1@atlascopco.com', 'c2@atlascopco.com', 'c3@atlascopco.com'];
    const ids = await Promise.all(emails.map((e) => createUser(pool, e)));
    await book(pool, { userId: ids[0], email: emails[0], dayId: day, time: '09:00' });
    await book(pool, { userId: ids[1], email: emails[1], dayId: day, time: '09:00' });
    await expect(book(pool, { userId: ids[2], email: emails[2], dayId: day, time: '09:00' })).rejects.toThrow('FULL');
    await expect(book(pool, { userId: ids[2], email: emails[2], dayId: day, time: '09:30' })).rejects.toThrow('SLOT_BLOCKED');
    await expect(book(pool, { userId: ids[2], email: emails[2], dayId: day, time: '09:15' })).rejects.toThrow('SLOT_INVALID');
  });

  it('guarda a hora certa em UTC nas semanas da mudança de hora (cenário 12)', async () => {
    const before = await createDay(pool, 'medical', '2026-03-27');
    const after = await createDay(pool, 'medical', '2026-03-30');
    const october = await createDay(pool, 'medical', '2026-10-26');
    const u = await createUser(pool, 'dst@atlascopco.com');
    const ids = [
      await book(pool, { userId: u, email: 'dst@atlascopco.com', dayId: before, time: '09:00' }),
      await book(pool, { userId: u, email: 'dst@atlascopco.com', dayId: after, time: '09:00' }),
      await book(pool, { userId: u, email: 'dst@atlascopco.com', dayId: october, time: '09:00' }),
    ];
    const { rows } = await pool.query(
      'select starts_at from public.bookings where id = any($1) order by starts_at',
      [ids],
    );
    expect(rows.map((r) => (r.starts_at as Date).toISOString())).toEqual([
      '2026-03-27T09:00:00.000Z',
      '2026-03-30T08:00:00.000Z',
      '2026-10-26T09:00:00.000Z',
    ]);
  });

  it('nunca apaga marcações e anonimiza as antigas', async () => {
    const day = await createDay(pool, 'massage', '2024-01-05');
    const u = await createUser(pool, 'antigo@atlascopco.com');
    const id = await book(pool, { userId: u, email: 'antigo@atlascopco.com', dayId: day, time: '09:00' });
    const { rows: n } = await pool.query('select public.anonymize_old_bookings(12) as n');
    expect(n[0].n).toBeGreaterThanOrEqual(1);
    const { rows } = await pool.query('select email, full_name, user_id from public.bookings where id = $1', [id]);
    expect(rows[0]).toMatchObject({ full_name: 'Anonimizado', user_id: null });
    expect(rows[0].email).not.toContain('antigo');
  });

  it('limita os pedidos por janela de tempo', async () => {
    const results: boolean[] = [];
    for (let i = 0; i < 4; i++) {
      const { rows } = await pool.query("select public.hit_rate_limit('login:x', 3, 600) as ok");
      results.push(rows[0].ok);
    }
    expect(results).toEqual([true, true, true, false]);
  });
});
