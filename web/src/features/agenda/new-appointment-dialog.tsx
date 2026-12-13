import { Building2, Phone } from 'lucide-react'
import { useState } from 'react'
import { useCreateAppointment } from '@/api/agenda'
import type { ISODate, Resource } from '@/api/contract'
import { useParticipants } from '@/api/participants'
import { useStudy } from '@/api/studies'
import { ActionError } from '@/components/data-states'
import { Field } from '@/components/field'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/input'
import { addMinutes, formatDayLong, formatTime } from '@/lib/dates'
import { patientLabel } from '@/lib/patients'
import { cn } from '@/lib/utils'

export interface NewAppointmentStart {
  day: ISODate
  time: string
  resourceId?: string
  /** Fi de l'espai lliure, per avisar si la prova no hi cap. */
  until?: string
}

const QUICK = ['Visita nova del protocol', 'Petició del pacient', 'Recuperar una cita anul·lada', 'Trucada de seguiment']

/** Cita nova en un espai lliure de l'agenda, presencial o telefònica. */
export function NewAppointmentDialog({
  start, resources, onClose, onCreated,
}: {
  start: NewAppointmentStart
  resources: readonly Resource[]
  onClose: () => void
  onCreated: (start: string) => void
}) {
  const patients = useParticipants()
  const create = useCreateAppointment()
  const initial = resources.find((item) => item.id === start.resourceId)
  const [patientId, setPatientId] = useState('')
  const patient = patients.data?.find((item) => item.id === patientId)
  const study = useStudy(patient?.study_id)
  const [visitId, setVisitId] = useState('')
  const [activityId, setActivityId] = useState('')
  const [day, setDay] = useState(start.day)
  const [time, setTime] = useState(start.time)
  const [modality, setModality] = useState<'presencial' | 'telefonica'>('presencial')
  const [professional, setProfessional] = useState(initial && initial.kind !== 'space' ? initial.id : '')
  const [space, setSpace] = useState(initial?.kind === 'space' ? initial.id : '')
  const [reason, setReason] = useState('')

  const visit = visitId || patient?.progress.current || ''
  const activity = study.data?.activities.find((item) => item.id === activityId)
  const end = activity ? addMinutes(`${day}T${time}`, activity.duration_min) : null
  const tooLong = end !== null && start.until !== undefined && day === start.day && end > start.until
  const resourceIds = [professional, ...(modality === 'presencial' && space ? [space] : [])].filter(Boolean)
  const ready = patient && activity && visit && professional && reason.trim() && (modality === 'telefonica' || space)

  return (
    <Dialog open onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogTitle>Cita nova</DialogTitle>
        <DialogDescription>
          Espai lliure: {formatDayLong(start.day)}, a les {start.time.replace(':', '.')}
          {initial ? ` · ${initial.name}` : ''}
        </DialogDescription>
        <form
          className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (!ready || !patient) return
            create.mutate(
              {
                participant_id: patient.id,
                study_id: patient.study_id,
                visit_id: visit,
                activity_id: activityId,
                start: `${day}T${time}`,
                resource_ids: resourceIds,
                modality,
                reason,
              },
              { onSuccess: () => onCreated(`${day}T${time}`) },
            )
          }}
        >
          <fieldset className="col-span-2">
            <legend className="mb-1.5 text-small font-semibold">Tipus de cita</legend>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { value: 'presencial', label: 'Presencial', detail: 'El pacient ve a l’hospital', icon: Building2 },
                  { value: 'telefonica', label: 'Telefònica', detail: 'Es fa per telèfon, sense espai', icon: Phone },
                ] as const
              ).map((option) => {
                const Icon = option.icon
                const active = modality === option.value
                return (
                  <label
                    key={option.value}
                    className={cn(
                      'flex cursor-pointer items-center gap-2.5 rounded-control border px-3 py-2',
                      active ? 'border-brand bg-brand-soft' : 'border-line hover:border-brand',
                    )}
                  >
                    <input
                      type="radio"
                      name="modalitat"
                      className="sr-only"
                      checked={active}
                      onChange={() => setModality(option.value)}
                    />
                    <Icon className="size-5 text-brand-action" aria-hidden />
                    <span>
                      <span className="block text-item font-semibold">{option.label}</span>
                      <span className="block text-small text-ink-soft">{option.detail}</span>
                    </span>
                  </label>
                )
              })}
            </div>
          </fieldset>
          <Field label="Pacient">
            {(props) => (
              <Select {...props} value={patientId} onChange={(event) => { setPatientId(event.target.value); setVisitId(''); setActivityId('') }}>
                <option value="">Tria el pacient</option>
                {patients.data?.map((item) => (
                  <option key={item.id} value={item.id}>
                    {patientLabel(item.id)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Visita">
            {(props) => (
              <Select {...props} value={visit} disabled={!study.data} onChange={(event) => setVisitId(event.target.value)}>
                {!study.data && <option value="">Primer tria el pacient</option>}
                {study.data?.visits.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <div className="col-span-2">
            <Field label="Prova">
              {(props) => (
                <Select {...props} value={activityId} disabled={!study.data} onChange={(event) => setActivityId(event.target.value)}>
                  <option value="">Tria la prova</option>
                  {study.data?.activities.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} ({item.duration_min} min)
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
          <Field label="Dia">
            {(props) => <Input {...props} type="date" value={day} onChange={(event) => setDay(event.target.value)} />}
          </Field>
          <div>
            <Field label="Hora d’inici">
              {(props) => <Input {...props} type="time" step={300} value={time} onChange={(event) => setTime(event.target.value)} />}
            </Field>
            {end && (
              <p className={cn('mt-1 text-small', tooLong ? 'font-semibold text-critical' : 'text-ink-soft')}>
                Acaba a les {formatTime(end)}
                {tooLong && ': no hi cap a l’espai lliure'}
              </p>
            )}
          </div>
          <Field label="Professional o equip">
            {(props) => (
              <Select {...props} value={professional} onChange={(event) => setProfessional(event.target.value)}>
                <option value="">Tria’l</option>
                {resources
                  .filter((item) => item.kind !== 'space')
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
              </Select>
            )}
          </Field>
          <Field label={modality === 'telefonica' ? 'Espai (no cal per telèfon)' : 'Espai'}>
            {(props) => (
              <Select {...props} value={modality === 'telefonica' ? '' : space} disabled={modality === 'telefonica'} onChange={(event) => setSpace(event.target.value)}>
                <option value="">{modality === 'telefonica' ? 'Sense espai' : 'Tria l’espai'}</option>
                {resources
                  .filter((item) => item.kind === 'space')
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
              </Select>
            )}
          </Field>
          <div className="col-span-2">
            <p className="mb-1.5 text-small font-semibold">Motiu de la cita nova, obligatori</p>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {QUICK.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setReason(item)}
                  className={cn(
                    'rounded-full border px-2.5 py-0.5 text-small',
                    reason === item ? 'border-brand bg-brand-soft font-semibold' : 'border-line hover:border-brand',
                  )}
                >
                  {item}
                </button>
              ))}
            </div>
            <Input aria-label="Motiu de la cita nova" value={reason} onChange={(event) => setReason(event.target.value)} />
          </div>
          <div className="col-span-2">
            <ActionError error={create.error} />
          </div>
          <DialogFooter className="col-span-2">
            <Button variant="secondary" onClick={onClose}>
              Cancel·lar
            </Button>
            <Button type="submit" disabled={!ready || create.isPending}>
              Crear la cita
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
