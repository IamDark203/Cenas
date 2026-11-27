/**
 * Infraestrutura dos testes de integração: cria uma base de dados limpa num Postgres real,
 * aplica o stub do Supabase e as migrações. Defina TEST_DATABASE_URL (ligação de superutilizador),
 * por exemplo: postgres://postgres@127.0.0.1:54329/postgres
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';

export const ADMIN_URL = process.env.TEST_DATABASE_URL;
export const hasDb = Boolean(ADMIN_URL);

const root = join(import.meta.dirname, '..', '..');

export async function createTestDatabase(name: string): Promise<string> {
  const admin = new pg.Client({ connectionString: ADMIN_URL });
  await admin.connect();
  await admin.query(`drop database if exists ${name} with (force)`);
  await admin.query(`create database ${name}`);
  await admin.end();

  const url = new URL(ADMIN_URL as string);
  url.pathname = `/${name}`;
  const client = new pg.Client({ connectionString: url.toString() });
  await client.connect();
  await client.query(readFileSync(join(import.meta.dirname, 'fixtures', 'supabase_stub.sql'), 'utf8'));
  const migrations = readdirSync(join(root, 'supabase', 'migrations')).filter((f) => f.endsWith('.sql')).sort();
  for (const file of migrations) await client.query(readFileSync(join(root, 'supabase', 'migrations', file), 'utf8'));
  await client.end();
  return url.toString();
}

/** Executa `fn` como um utilizador autenticado (RLS ativa), dentro de uma transação revertida no fim. */
export async function asUser<T>(pool: pg.Pool, userId: string, fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query('begin');
    await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: userId, role: 'authenticated' })]);
    await c.query('set local role authenticated');
    return await fn(c);
  } finally {
    await c.query('rollback');
    c.release();
  }
}

export async function createUser(pool: pg.Pool, email: string, name = 'Colaborador Teste'): Promise<string> {
  const { rows } = await pool.query('insert into auth.users (email) values ($1) returning id', [email]);
  await pool.query('update public.profiles set full_name = $2 where id = $1', [rows[0].id, name]);
  return rows[0].id as string;
}

export async function createDay(
  pool: pg.Pool,
  module: 'massage' | 'medical',
  date: string,
  opts: { start?: string; end?: string; minutes?: number; capacity?: number } = {},
): Promise<string> {
  const { rows } = await pool.query(
    `insert into public.session_days (module, date, start_time, end_time, slot_minutes, capacity)
     values ($1, $2, $3, $4, $5, $6) returning id`,
    [module, date, opts.start ?? '09:00', opts.end ?? '12:30', opts.minutes ?? 30, opts.capacity ?? 1],
  );
  return rows[0].id as string;
}

export async function book(
  db: pg.Pool | pg.Client,
  args: { userId: string | null; email: string; dayId: string; time: string; override?: string },
): Promise<string> {
  const { rows } = await db.query('select public.book_slot($1, $2, $3, $4, $5, $6, $7) as id', [
    args.userId, args.email, 'Nome Teste', args.dayId, args.time, args.email, args.override ?? null,
  ]);
  return rows[0].id as string;
}
