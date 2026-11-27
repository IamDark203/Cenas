import { saveSettingsAction } from '@/app/actions/admin';
import { ActionForm } from '@/components/ui/action-form';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input, Textarea } from '@/components/ui/form';
import { SubmitButton } from '@/components/ui/submit-button';
import { requireSuperAdmin, getSettings } from '@/lib/server/context';

export const metadata = { title: 'Configurações' };

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2">{children}</CardContent>
    </Card>
  );
}

function Check({ name, label, checked }: { name: string; label: string; checked: boolean }) {
  return (
    <label className="flex items-center gap-2 text-sm font-medium sm:col-span-2">
      <input type="checkbox" name={name} defaultChecked={checked} className="h-4 w-4" /> {label}
    </label>
  );
}

export default async function SettingsPage() {
  await requireSuperAdmin();
  const s = await getSettings();
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Configurações</h1>
      <ActionForm action={saveSettingsAction} className="space-y-6">
        <Section title="Empresa e contactos">
          <Field label="Nome da empresa" htmlFor="companyName"><Input id="companyName" name="companyName" defaultValue={s.companyName} required /></Field>
          <Field label="Domínios autorizados" htmlFor="allowedDomains" hint="Separados por ponto e vírgula, ex.: atlascopco.com; external.atlascopco.com">
            <Input id="allowedDomains" name="allowedDomains" defaultValue={s.allowedDomains.join('; ')} required />
          </Field>
          <Field label="Email de contacto para dúvidas" htmlFor="contactEmail"><Input id="contactEmail" name="contactEmail" type="email" defaultValue={s.contactEmail} required /></Field>
          <Field label="Email de envio das notificações" htmlFor="senderEmail" hint="Tem de estar autorizado no servidor de email (SMTP/Resend)."><Input id="senderEmail" name="senderEmail" type="email" defaultValue={s.senderEmail} required /></Field>
          <Field label="Logótipo (URL ou caminho)" htmlFor="logoUrl"><Input id="logoUrl" name="logoUrl" defaultValue={s.logoUrl} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Cor principal" htmlFor="brandPrimary"><Input id="brandPrimary" name="brandPrimary" defaultValue={s.brandPrimary} pattern="#[0-9a-fA-F]{6}" /></Field>
            <Field label="Cor secundária" htmlFor="brandSecondary"><Input id="brandSecondary" name="brandSecondary" defaultValue={s.brandSecondary} pattern="#[0-9a-fA-F]{6}" /></Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Mensagem de boas-vindas" htmlFor="welcomeText"><Textarea id="welcomeText" name="welcomeText" defaultValue={s.welcomeText} /></Field>
          </div>
        </Section>

        <Section title="Massagens">
          <Field label="Local" htmlFor="massageLocation"><Input id="massageLocation" name="massageLocation" defaultValue={s.massage.location} required /></Field>
          <Field label="Capacidade padrão por vaga" htmlFor="massageCapacity"><Input id="massageCapacity" name="massageCapacity" type="number" min={1} max={50} defaultValue={s.massage.capacity} /></Field>
          <Field label="Janela de marcação (meses)" htmlFor="massageWindowMonths"><Input id="massageWindowMonths" name="massageWindowMonths" type="number" min={1} max={24} defaultValue={s.massage.windowMonths} /></Field>
          <Field label="Marcar até (dias úteis antes)" htmlFor="massageBookDays"><Input id="massageBookDays" name="massageBookDays" type="number" min={0} max={60} defaultValue={s.massage.bookBusinessDaysBefore} /></Field>
          <Field label="Desmarcar até (dias úteis antes)" htmlFor="massageCancelDays"><Input id="massageCancelDays" name="massageCancelDays" type="number" min={0} max={60} defaultValue={s.massage.cancelBusinessDaysBefore} /></Field>
          <Check name="rotationEnabled" label="Regra de rotação mensal ligada (1 massagem por mês, sem meses seguidos)" checked={s.massage.rotationEnabled} />
          <div className="sm:col-span-2">
            <Field label="Instruções" htmlFor="massageInstructions"><Textarea id="massageInstructions" name="massageInstructions" defaultValue={s.massage.instructions} /></Field>
          </div>
        </Section>

        <Section title="Consultas médicas">
          <Field label="Local" htmlFor="medicalLocation"><Input id="medicalLocation" name="medicalLocation" defaultValue={s.medical.location} required /></Field>
          <Field label="Capacidade padrão por vaga" htmlFor="medicalCapacity"><Input id="medicalCapacity" name="medicalCapacity" type="number" min={1} max={50} defaultValue={s.medical.capacity} /></Field>
          <Field label="Janela de marcação (meses)" htmlFor="medicalWindowMonths"><Input id="medicalWindowMonths" name="medicalWindowMonths" type="number" min={1} max={24} defaultValue={s.medical.windowMonths} /></Field>
          <Field label="Marcar até (dias antes)" htmlFor="medicalBookDays"><Input id="medicalBookDays" name="medicalBookDays" type="number" min={0} max={60} defaultValue={s.medical.bookDaysBefore} /></Field>
          <Field label="Desmarcar até (dias antes)" htmlFor="medicalCancelDays"><Input id="medicalCancelDays" name="medicalCancelDays" type="number" min={0} max={60} defaultValue={s.medical.cancelDaysBefore} /></Field>
          <Field label="Máximo de consultas futuras por pessoa" htmlFor="maxFutureBookings" hint="Deixa vazio para não haver limite.">
            <Input id="maxFutureBookings" name="maxFutureBookings" type="number" min={1} max={50} defaultValue={s.medical.maxFutureBookings ?? ''} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Instruções" htmlFor="medicalInstructions"><Textarea id="medicalInstructions" name="medicalInstructions" defaultValue={s.medical.instructions} /></Field>
          </div>
        </Section>

        <Section title="Lembretes e dados">
          <Check name="remindersEnabled" label="Enviar lembrete automático por email" checked={s.reminders.enabled} />
          <Field label="Lembrete (dias úteis antes)" htmlFor="reminderDays"><Input id="reminderDays" name="reminderDays" type="number" min={1} max={10} defaultValue={s.reminders.businessDaysBefore} /></Field>
          <Field label="Anonimizar dados após (meses)" htmlFor="retentionMonths"><Input id="retentionMonths" name="retentionMonths" type="number" min={1} max={120} defaultValue={s.retentionMonths} /></Field>
        </Section>

        <SubmitButton size="lg">Guardar configurações</SubmitButton>
      </ActionForm>
    </div>
  );
}
