import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asUser, book, createDay, createTestDatabase, createUser, hasDb } from './db';

describe.skipIf(!hasDb)('Row Level Security e privacidade', () => {
  let pool: pg.Pool;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: await createTestDatabase('portal_test_rls') });
    for (const [key, email] of Object.entries({
      ana: 'ana@atlascopco.com',
      bruno: 'bruno@external.atlascopco.com',
      massageAdmin: 'massagens@atlascopco.com',
      medicalAdmin: 'medico@atlascopco.com',
      superAdmin: 'super@atlascopco.com',
    })) {
      ids[key] = await createUser(pool, email);
      ids[`${key}Email`] = email;
    }
    await pool.query(`insert into public.admin_roles (email, role) values
      ('massagens@atlascopco.com', 'massage_admin'),
      ('medico@atlascopco.com', 'medical_admin'),
      ('super@atlascopco.com', 'super_admin')`);
    const massageDay = await createDay(pool, 'massage', '2027-03-12');
    const medicalDay = await createDay(pool, 'medical', '2027-03-10');
    await book(pool, { userId: ids.ana, email: ids.anaEmail, dayId: massageDay, time: '09:00' });
    await book(pool, { userId: ids.ana, email: ids.anaEmail, dayId: medicalDay, time: '09:00' });
    await book(pool, { userId: ids.bruno, email: ids.brunoEmail, dayId: medicalDay, time: '09:30' });
  });
  afterAll(async () => pool?.end());

  const visible = (userId: string) =>
    asUser(pool, userId, async (c) => (await c.query('select module, email from public.bookings order by module, email')).rows);

  it('um colaborador só vê as suas marcações (cenário 9)', async () => {
    const rows = await visible(ids.bruno);
    expect(rows).toEqual([{ module: 'medical', email: ids.brunoEmail }]);
    const profiles = await asUser(pool, ids.bruno, async (c) => (await c.query('select email from public.profiles')).rows);
    expect(profiles).toEqual([{ email: ids.brunoEmail }]);
  });

  it('a ocupação mostra só contagens, sem dados pessoais', async () => {
    const rows = await asUser(pool, ids.bruno, async (c) =>
      (await c.query("select * from public.slot_occupancy('medical', '2027-03-01', '2027-03-31') order by slot_time")).rows,
    );
    expect(rows.map((r) => Object.keys(r).sort())).toEqual([
      ['day_id', 'slot_time', 'taken'],
      ['day_id', 'slot_time', 'taken'],
    ]);
  });

  it('um admin de massagens não acede às marcações de consultas (cenário 10)', async () => {
    const rows = await visible(ids.massageAdmin);
    expect(rows.every((r) => r.module === 'massage')).toBe(true);
    expect(rows).toHaveLength(1);
  });

  it('o admin de consultas vê só consultas; o super-admin vê tudo', async () => {
    expect((await visible(ids.medicalAdmin)).map((r) => r.module)).toEqual(['medical', 'medical']);
    expect(await visible(ids.superAdmin)).toHaveLength(3);
  });

  it('a auditoria só é visível para o super-admin', async () => {
    const count = (u: string) =>
      asUser(pool, u, async (c) => (await c.query('select count(*)::int as n from public.audit_log')).rows[0].n);
    expect(await count(ids.massageAdmin)).toBe(0);
    expect(await count(ids.superAdmin)).toBeGreaterThan(0);
  });

  it('os colaboradores não conseguem escrever diretamente nem chamar as funções de marcação', async () => {
    await expect(
      asUser(pool, ids.bruno, (c) => c.query("update public.bookings set status = 'cancelled'")),
    ).rejects.toThrow(/permission denied/);
    await expect(
      asUser(pool, ids.bruno, (c) =>
        c.query("select public.book_slot($1, 'x@atlascopco.com', 'X', gen_random_uuid(), '09:00', 'x')", [ids.bruno]),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      asUser(pool, ids.bruno, (c) => c.query("update public.profiles set email = 'outro@atlascopco.com'")),
    ).rejects.toThrow(/permission denied/);
  });

  it('pode editar o próprio nome mas não o de outros', async () => {
    const changed = await asUser(pool, ids.bruno, async (c) => {
      await c.query("update public.profiles set full_name = 'Hacker'");
      return (await c.query('select id, full_name from public.profiles')).rows;
    });
    expect(changed).toEqual([{ id: ids.bruno, full_name: 'Hacker' }]);
  });

  it('um email de um domínio não autorizado é recusado na base de dados (cenário 9)', async () => {
    await pool.query(`update public.app_settings set data = '{"allowedDomains":["atlascopco.com","external.atlascopco.com"]}'`);
    await expect(pool.query("insert into auth.users (email) values ('intruso@gmail.com')")).rejects.toThrow('DOMAIN_NOT_ALLOWED');
    await expect(pool.query("insert into auth.users (email) values ('nova@AtlasCopco.com')")).resolves.toBeTruthy();
  });

  it('anon não vê nada', async () => {
    const c = await pool.connect();
    try {
      await c.query('begin; set local role anon');
      await expect(c.query('select * from public.bookings')).rejects.toThrow(/permission denied/);
    } finally {
      await c.query('rollback');
      c.release();
    }
  });
});
