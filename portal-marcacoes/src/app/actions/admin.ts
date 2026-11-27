'use server';
/** Server Actions do backoffice. Cada ação valida o perfil antes de usar a chave de serviço. */
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { AppError, toUserMessage } from '@/lib/errors';
import { isAllowedEmail, isValidEmailFormat, normalizeEmail } from '@/lib/rules/email';
import { isDateKey, isTime } from '@/lib/rules/time';
import { actionUser, getSettings, serviceDeps } from '@/lib/server/context';
import { cancelAsAdmin, createBooking, setAttendance } from '@/lib/services/bookingService';
import {
  addSessionDays,
  previewScheduleChange,
  removeSessionDay,
  seriesDates,
  setSlotBlocked,
  updateSessionDay,
} from '@/lib/services/dayService';
import { type AppSettings, type Module, type ScheduleDefaults } from '@/lib/settings';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { type ActionResult, type AdminRole, canManageModule, hasRole } from '@/lib/types';

const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const int = (fd: FormData, k: string) => Number.parseInt(str(fd, k), 10);
const moduleOf = (fd: FormData): Module => {
  const m = str(fd, 'module');
  if (m !== 'massage' && m !== 'medical') throw new AppError('Módulo inválido.');
  return m;
};
const scheduleOf = (fd: FormData): ScheduleDefaults => ({
  startTime: str(fd, 'startTime'),
  endTime: str(fd, 'endTime'),
  slotMinutes: int(fd, 'slotMinutes'),
  capacity: int(fd, 'capacity'),
});

async function run(fn: () => Promise<ActionResult>): Promise<ActionResult> {
  try {
    return await fn();
  } catch (error) {
    return { ok: false, message: toUserMessage(error) };
  }
}

async function adminFor(module: Module) {
  const user = await actionUser();
  if (!canManageModule(user, module)) throw new AppError('Não tens permissão para gerir este módulo.');
  return user;
}

async function superAdmin() {
  const user = await actionUser();
  if (!hasRole(user, 'super_admin')) throw new AppError('Apenas o super-admin pode fazer esta alteração.');
  return user;
}

// ---------------- Datas e horários ----------------

export async function addDaysAction(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const module = moduleOf(fd);
    const user = await adminFor(module);
    const mode = str(fd, 'mode');
    const dates =
      mode === 'series'
        ? seriesDates(str(fd, 'from'), str(fd, 'to'), fd.getAll('weekdays').map((w) => Number(w)))
        : [str(fd, 'date')];
    const { created, skipped } = await addSessionDays(await serviceDeps(), user, module, dates, scheduleOf(fd));
    revalidatePath('/admin/datas');
    const extra = skipped.length ? ` ${skipped.length} já existiam e foram ignoradas.` : '';
    return { ok: true, message: `${created} data(s) adicionada(s).${extra}` };
  });
}

export async function updateDayAction(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const dayId = str(fd, 'dayId');
    const deps = await serviceDeps();
    const day = await deps.repo.getDay(dayId);
    if (!day) throw new AppError('Data não encontrada.');
    const user = await adminFor(day.module);
    const schedule = scheduleOf(fd);
    const affected = await previewScheduleChange(deps, dayId, schedule);
    if (affected > 0 && fd.get('confirm') !== 'on') {
      return {
        ok: false,
        message: `Esta alteração afeta ${affected} marcação(ões), que serão canceladas e as pessoas avisadas por email. Marca a caixa de confirmação para continuar.`,
      };
    }
    const { cancelled } = await updateSessionDay(deps, user, dayId, schedule);
    revalidatePath(`/admin/datas/${dayId}`);
    return { ok: true, message: cancelled ? `Horário atualizado. ${cancelled} marcação(ões) cancelada(s) e notificada(s).` : 'Horário atualizado.' };
  });
}

export async function toggleSlotAction(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const dayId = str(fd, 'dayId');
    const time = str(fd, 'time');
    if (!isTime(time)) throw new AppError('Hora inválida.');
    const deps = await serviceDeps();
    const day = await deps.repo.getDay(dayId);
    if (!day) throw new AppError('Data não encontrada.');
    const user = await adminFor(day.module);
    const block = str(fd, 'block') === '1';
    const { cancelled } = await setSlotBlocked(deps, user, dayId, time, block);
    revalidatePath(`/admin/datas/${dayId}`);
    return { ok: true, message: block ? `Vaga das ${time} bloqueada.${cancelled ? ` ${cancelled} marcação cancelada e notificada.` : ''}` : `Vaga das ${time} desbloqueada.` };
  });
}

export async function removeDayAction(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  let module: Module;
  const result = await run(async () => {
    const dayId = str(fd, 'dayId');
    const deps = await serviceDeps();
    const day = await deps.repo.getDay(dayId);
    if (!day) throw new AppError('Data não encontrada.');
    module = day.module;
    const user = await adminFor(day.module);
    await removeSessionDay(deps, user, dayId);
    return { ok: true };
  });
  if (!result.ok) return result;
  revalidatePath('/admin/datas');
  // biome-ignore lint/style/noNonNullAssertion: definido dentro de run quando ok
  redirect(`/admin/datas?modulo=${module!}&removida=1`);
}

export async function saveDefaultScheduleAction(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const module = moduleOf(fd);
    const user = await adminFor(module);
    const schedule = scheduleOf(fd);
    const { validateSchedule } = await import('@/lib/services/dayService');
    validateSchedule(schedule);
    await patchSettings(user.email, { [module]: schedule });
    return { ok: true, message: 'Horário padrão guardado. As novas datas já vêm pré-preenchidas com estes valores.' };
  });
}

// ---------------- Marcações ----------------

export async function adminBookingStatusAction(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await actionUser();
    const deps = await serviceDeps();
    const id = str(fd, 'bookingId');
    const op = str(fd, 'op');
    if (op === 'cancel') {
      const booking = await deps.repo.getBooking(id);
      if (!booking) throw new AppError('Marcação não encontrada.');
      const reason = str(fd, 'reason') || 'Cancelada pela organização.';
      const done = await cancelAsAdmin(deps, user, booking, reason);
      if (!done) throw new AppError('Esta marcação já não está ativa.');
    } else if (op === 'done' || op === 'no_show') {
      await setAttendance(deps, user, id, op);
    } else throw new AppError('Ação inválida.');
    revalidatePath('/admin/marcacoes');
    return { ok: true, message: op === 'cancel' ? 'Marcação cancelada e colaborador notificado.' : 'Estado atualizado.' };
  });
}

export async function adminCreateBookingAction(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await actionUser();
    const deps = await serviceDeps();
    const email = normalizeEmail(str(fd, 'email'));
    if (!isValidEmailFormat(email) || !isAllowedEmail(email, deps.settings.allowedDomains)) {
      throw new AppError('Indica um email corporativo válido.');
    }
    const { data: profile } = await supabaseAdmin().from('profiles').select('id').eq('email', email).maybeSingle();
    const booking = await createBooking(deps, {
      actor: user,
      dayId: str(fd, 'dayId'),
      time: str(fd, 'time'),
      fullName: str(fd, 'fullName'),
      onBehalfOf: { email, userId: profile?.id ?? null },
      overrideReason: str(fd, 'overrideReason') || null,
    });
    revalidatePath('/admin/marcacoes');
    return { ok: true, message: `Marcação criada para ${booking.full_name} (${booking.slot_date} às ${booking.slot_time}). Foi enviado o email de confirmação.` };
  });
}

// ---------------- Configurações ----------------

async function patchSettings(actorEmail: string, patch: Record<string, unknown>) {
  const db = supabaseAdmin();
  const { data } = await db.from('app_settings').select('data').eq('id', 1).single();
  const current = (data?.data ?? {}) as Record<string, unknown>;
  const next: Record<string, unknown> = { ...current };
  for (const [k, v] of Object.entries(patch)) {
    const cur = current[k];
    next[k] = v && typeof v === 'object' && !Array.isArray(v) && cur && typeof cur === 'object' ? { ...(cur as object), ...v } : v;
  }
  const { error } = await db.from('app_settings').update({ data: next, updated_at: new Date().toISOString(), updated_by: actorEmail }).eq('id', 1);
  if (error) throw new AppError('Não foi possível guardar as configurações.');
  await db.from('audit_log').insert({ actor_email: actorEmail, action: 'settings.update', entity: 'settings', details: { before: current, after: next } });
  revalidatePath('/', 'layout');
}

function positiveInt(v: number, label: string, max = 1000): number {
  if (!Number.isInteger(v) || v < 0 || v > max) throw new AppError(`Valor inválido em “${label}”.`);
  return v;
}

export async function saveSettingsAction(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await superAdmin();
    const domains = str(fd, 'allowedDomains').split(/[;,\s]+/).map((d) => d.trim().toLowerCase().replace(/^@/, '')).filter(Boolean);
    if (domains.length === 0 || domains.some((d) => !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d))) throw new AppError('Indica pelo menos um domínio válido.');
    for (const k of ['contactEmail', 'senderEmail']) if (!isValidEmailFormat(str(fd, k))) throw new AppError('Indica emails válidos.');
    for (const k of ['brandPrimary', 'brandSecondary']) if (!/^#[0-9a-f]{6}$/i.test(str(fd, k))) throw new AppError('As cores têm de estar no formato #RRGGBB.');
    const maxFuture = str(fd, 'maxFutureBookings');
    const patch: Partial<Record<keyof AppSettings, unknown>> = {
      companyName: str(fd, 'companyName') || 'Atlas Copco',
      allowedDomains: domains,
      contactEmail: normalizeEmail(str(fd, 'contactEmail')),
      senderEmail: normalizeEmail(str(fd, 'senderEmail')),
      logoUrl: str(fd, 'logoUrl') || '/logo.png',
      brandPrimary: str(fd, 'brandPrimary'),
      brandSecondary: str(fd, 'brandSecondary'),
      welcomeText: str(fd, 'welcomeText'),
      retentionMonths: Math.max(1, positiveInt(int(fd, 'retentionMonths'), 'Retenção de dados', 120)),
      reminders: { enabled: fd.get('remindersEnabled') === 'on', businessDaysBefore: Math.max(1, positiveInt(int(fd, 'reminderDays'), 'Lembrete', 10)) },
      massage: {
        location: str(fd, 'massageLocation'),
        instructions: str(fd, 'massageInstructions'),
        windowMonths: Math.max(1, positiveInt(int(fd, 'massageWindowMonths'), 'Janela de marcação', 24)),
        bookBusinessDaysBefore: positiveInt(int(fd, 'massageBookDays'), 'Prazo de marcação', 60),
        cancelBusinessDaysBefore: positiveInt(int(fd, 'massageCancelDays'), 'Prazo de desmarcação', 60),
        rotationEnabled: fd.get('rotationEnabled') === 'on',
        capacity: Math.max(1, positiveInt(int(fd, 'massageCapacity'), 'Capacidade', 50)),
      },
      medical: {
        location: str(fd, 'medicalLocation'),
        instructions: str(fd, 'medicalInstructions'),
        windowMonths: Math.max(1, positiveInt(int(fd, 'medicalWindowMonths'), 'Janela de marcação', 24)),
        bookDaysBefore: positiveInt(int(fd, 'medicalBookDays'), 'Prazo de marcação', 60),
        cancelDaysBefore: positiveInt(int(fd, 'medicalCancelDays'), 'Prazo de desmarcação', 60),
        maxFutureBookings: maxFuture === '' ? null : Math.max(1, positiveInt(Number(maxFuture), 'Limite de consultas', 50)),
        capacity: Math.max(1, positiveInt(int(fd, 'medicalCapacity'), 'Capacidade', 50)),
      },
    };
    await patchSettings(user.email, patch);
    return { ok: true, message: 'Configurações guardadas.' };
  });
}

// ---------------- Feriados e encerramentos ----------------

export async function addClosureAction(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await actionUser();
    if (user.roles.length === 0) throw new AppError('Sem permissão.');
    const date = str(fd, 'date');
    const name = str(fd, 'name');
    if (!isDateKey(date) || !name) throw new AppError('Indica a data e a descrição.');
    const { error } = await supabaseAdmin().from('closures').upsert({ date, name });
    if (error) throw new AppError('Não foi possível guardar.');
    await (await serviceDeps()).repo.audit({ actorEmail: user.email, action: 'closure.add', entity: 'closure', entityId: date, details: { name } });
    revalidatePath('/admin/feriados');
    return { ok: true, message: 'Dia de encerramento adicionado.' };
  });
}

export async function removeClosureAction(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await actionUser();
    if (user.roles.length === 0) throw new AppError('Sem permissão.');
    const date = str(fd, 'date');
    await supabaseAdmin().from('closures').delete().eq('date', date);
    await (await serviceDeps()).repo.audit({ actorEmail: user.email, action: 'closure.remove', entity: 'closure', entityId: date });
    revalidatePath('/admin/feriados');
    return { ok: true, message: 'Removido.' };
  });
}

// ---------------- Utilizadores admin ----------------

const ROLES: AdminRole[] = ['massage_admin', 'medical_admin', 'super_admin'];

export async function addAdminAction(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await superAdmin();
    const email = normalizeEmail(str(fd, 'email'));
    const role = str(fd, 'role') as AdminRole;
    const settings = await getSettings();
    if (!isAllowedEmail(email, settings.allowedDomains)) throw new AppError('O email tem de ser de um domínio autorizado.');
    if (!ROLES.includes(role)) throw new AppError('Perfil inválido.');
    const { error } = await supabaseAdmin().from('admin_roles').upsert({ email, role, created_by: user.email });
    if (error) throw new AppError('Não foi possível guardar.');
    await (await serviceDeps()).repo.audit({ actorEmail: user.email, action: 'admin.grant', entity: 'admin_role', entityId: email, details: { role } });
    revalidatePath('/admin/utilizadores');
    return { ok: true, message: 'Perfil atribuído.' };
  });
}

export async function removeAdminAction(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const user = await superAdmin();
    const email = normalizeEmail(str(fd, 'email'));
    const role = str(fd, 'role') as AdminRole;
    if (email === user.email && role === 'super_admin') throw new AppError('Não podes retirar o teu próprio perfil de super-admin.');
    await supabaseAdmin().from('admin_roles').delete().eq('email', email).eq('role', role);
    await (await serviceDeps()).repo.audit({ actorEmail: user.email, action: 'admin.revoke', entity: 'admin_role', entityId: email, details: { role } });
    revalidatePath('/admin/utilizadores');
    return { ok: true, message: 'Perfil removido.' };
  });
}
