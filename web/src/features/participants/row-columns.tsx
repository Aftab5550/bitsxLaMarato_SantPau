import { ClipboardPen, Eye } from 'lucide-react'
import { useState } from 'react'
import type { Appointment, Participant, Study } from '@/api/contract'
import { useSession } from '@/app/session'
import { StatusTag } from '@/components/status-tag'
import { Button } from '@/components/ui/button'
import { formatDayMonthShort, formatDayTime } from '@/lib/dates'
import { createStore, useStore } from '@/lib/demo-store'
import { patientLabel } from '@/lib/patients'
import { FIELDS, manualDone, manualKey, OpenDocument, RegisterDialog, registrations } from './documents-and-visits'

/** Tancament de cada línia de la visita: qui l'ha comprovat i quan (demo). */
export const rowClosures = createStore<Record<string, { at: string; by: string }>>({})
/** Informes marcats com a rebuts a mà (demo). */
export const reportsReceived = createStore<Record<string, { at: string; by: string }>>({})

interface RowCellProps {
  participant: Participant
  study: Study
  visitId: string
  activity: { id: string; short_name: string }
  appointment: Appointment | undefined
}

const addDay = (at: string) => {
  const date = new Date(at.slice(0, 10) + 'T12:00:00')
  date.setDate(date.getDate() + 1)
  return date.toISOString().slice(0, 10) + at.slice(10)
}

/** Botó per registrar la visita d'aquesta línia en una finestra. */
export function RowRegisterCell({ participant, study, visitId, activity }: RowCellProps) {
  const { user, now } = useSession()
  const all = useStore(registrations)
  const key = `${participant.id}:fila:${visitId}:${activity.id}`
  const saved = all[key]
  const [mode, setMode] = useState<'edit' | 'view' | null>(null)
  const visit = study.visits.find((item) => item.id === visitId)?.name ?? visitId
  return (
    <>
      {!saved ? (
        <Button variant="secondary" className="h-7 gap-1 px-2 text-small" onClick={() => setMode('edit')}>
          <ClipboardPen className="size-3.5" aria-hidden />
          Registrar
        </Button>
      ) : (
        <button
          type="button"
          onClick={() => setMode(saved.complete ? 'view' : 'edit')}
          className="flex items-center gap-1"
          title={saved.complete ? 'Veure el registre' : 'Completar el registre'}
        >
          <StatusTag tone={saved.complete ? 'confirmed' : 'pending'}>{saved.complete ? 'Registrada' : 'Incompleta'}</StatusTag>
          <Eye className="size-3.5 text-ink-soft" aria-hidden />
        </button>
      )}
      {mode && (
        <RegisterDialog
          open
          onOpenChange={(open) => !open && setMode(null)}
          title={`${patientLabel(participant.id)} · ${visit} · ${activity.short_name}`}
          initial={saved}
          readOnly={mode === 'view'}
          onSave={(values) => {
            const complete = FIELDS.every((field) => (values[field.id] ?? '').trim() !== '')
            registrations.set((current) => ({ ...current, [key]: { at: now, by: user.display_name, values, complete } }))
          }}
        />
      )}
    </>
  )
}

/** Check de tancament: el marca qui fa la visita o el responsable, i queda el nom. */
export function RowClosureCell({ participant, visitId, activity }: RowCellProps) {
  const { user, now } = useSession()
  const all = useStore(rowClosures)
  const key = manualKey(participant.id, visitId, activity.id)
  const closed = all[key]
  return (
    <label
      className="flex cursor-pointer items-center gap-1.5 text-small"
      title={closed ? `Tancada per ${closed.by}, ${formatDayTime(closed.at)}` : 'Marcar quan s’hagi fet i comprovat'}
    >
      <input
        type="checkbox"
        className="size-4 accent-[var(--color-brand-action)]"
        checked={closed !== undefined}
        aria-label={`Tancament de ${activity.short_name}`}
        onChange={(event) =>
          rowClosures.set((current) => {
            const next = { ...current }
            if (event.target.checked) next[key] = { at: now, by: user.display_name }
            else delete next[key]
            return next
          })
        }
      />
      {closed ? <span className="truncate">{closed.by}</span> : <span className="text-ink-soft">Pendent</span>}
    </label>
  )
}

/** Data en què es va rebre l'informe de la prova. */
export function reportDate(
  appointment: Appointment | undefined,
  manual: { at: string } | undefined,
  now: string,
): string | null {
  if (manual) return manual.at
  if (!appointment || appointment.status !== 'done') return null
  if (appointment.result.status === 'available' || appointment.result.status === 'reviewed') {
    const next = addDay(appointment.end)
    return next < now ? next : appointment.end
  }
  return null
}

export function RowReportCell({ participant, visitId, activity, appointment }: RowCellProps) {
  const { user, now } = useSession()
  const received = useStore(reportsReceived)
  const done = useStore(manualDone)
  const key = manualKey(participant.id, visitId, activity.id)
  const date = reportDate(appointment, received[key], now)
  if (date) return <span className="text-small">Rebut el {formatDayMonthShort(date)}</span>
  const isDone = appointment?.status === 'done' || done[key] !== undefined
  if (!isDone) return <span className="text-small text-ink-soft">—</span>
  return (
    <button
      type="button"
      onClick={() => reportsReceived.set((current) => ({ ...current, [key]: { at: now, by: user.display_name } }))}
      className="rounded-control border border-line px-2 py-0.5 text-small hover:border-brand"
      title="Pendent de rebre. Marca-ho quan arribi l’informe."
    >
      Marcar rebut
    </button>
  )
}

export function RowDocumentCell({ participant, study, visitId, activity, appointment }: RowCellProps) {
  const { now } = useSession()
  const received = useStore(reportsReceived)
  const key = manualKey(participant.id, visitId, activity.id)
  const date = reportDate(appointment, received[key], now)
  if (appointment && (appointment.status === 'done' || date))
    return <OpenDocument item={appointment} study={study} participant={participant} />
  return <span className="text-small text-ink-soft">—</span>
}
