import { Field, Input } from '@/components/ui/form';
import type { ScheduleDefaults } from '@/lib/settings';

export function ScheduleFields({ defaults, idPrefix }: { defaults: ScheduleDefaults; idPrefix: string }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <Field label="Início" htmlFor={`${idPrefix}-start`}>
        <Input id={`${idPrefix}-start`} name="startTime" type="time" defaultValue={defaults.startTime} required />
      </Field>
      <Field label="Fim" htmlFor={`${idPrefix}-end`}>
        <Input id={`${idPrefix}-end`} name="endTime" type="time" defaultValue={defaults.endTime} required />
      </Field>
      <Field label="Duração (min)" htmlFor={`${idPrefix}-min`}>
        <Input id={`${idPrefix}-min`} name="slotMinutes" type="number" min={5} max={240} step={5} defaultValue={defaults.slotMinutes} required />
      </Field>
      <Field label="Capacidade por vaga" htmlFor={`${idPrefix}-cap`}>
        <Input id={`${idPrefix}-cap`} name="capacity" type="number" min={1} max={50} defaultValue={defaults.capacity} required />
      </Field>
    </div>
  );
}
