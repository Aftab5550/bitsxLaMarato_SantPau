import { GripVertical, Pencil, UserX, UserCheck } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useCan, useSession } from '@/app/session'
import { Field } from '@/components/field'
import { Screen, ScreenTitle } from '@/components/screen'
import { StatusTag } from '@/components/status-tag'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { Select, Textarea } from '@/components/ui/input'
import { formatDayTime } from '@/lib/dates'
import { createStore, useStore } from '@/lib/demo-store'
import { useParticipants } from '@/api/participants'
import { PATIENT_NAMES, patientLabel } from '@/lib/patients'
import { cn } from '@/lib/utils'

interface Doctor {
  id: string
  name: string
  section: string
  resource: string
  /** Pacients que pot portar alhora sense sobrecàrrega. */
  capacity: number
  leave: { from: string; reason: string } | null
}

interface Card {
  patient: string
  doctor: string
  priority: 'normal' | 'alta'
  note: string
}

interface Change {
  at: string
  by: string
  text: string
}

const INITIAL_DOCTORS: Doctor[] = [
  { id: 'NEU01', name: 'Dra. Laia Martí', section: 'Neurologia', resource: 'Neurologia 1', capacity: 4, leave: null },
  { id: 'NEU02', name: 'Dr. Pau Riera', section: 'Neurologia', resource: 'Neurologia 2', capacity: 4, leave: null },
  { id: 'NPS01', name: 'Dra. Anna Costa', section: 'Neuropsicologia', resource: 'Neuropsicologia 1', capacity: 3, leave: null },
  {
    id: 'NPS02', name: 'Dr. Marc Bosch', section: 'Neuropsicologia', resource: 'Neuropsicologia 2', capacity: 3,
    leave: { from: '2027-01-29', reason: 'Baixa mèdica fins al 15 de febrer' },
  },
  { id: 'INF01', name: 'Sílvia Prat', section: 'Infermeria', resource: 'Infermeria 1', capacity: 4, leave: null },
  { id: 'INF02', name: 'Oriol Camps', section: 'Infermeria', resource: 'Infermeria 2', capacity: 4, leave: null },
]

const INITIAL_CARDS: Card[] = [
  { patient: 'P001', doctor: 'NEU01', priority: 'alta', note: 'Cita de RM afectada per l’avaria.' },
  { patient: 'P002', doctor: 'NEU01', priority: 'normal', note: 'Demana anul·lar la visita del 3 de febrer.' },
  { patient: 'P003', doctor: 'NEU01', priority: 'normal', note: '' },
  { patient: 'P004', doctor: 'NEU01', priority: 'normal', note: '' },
  { patient: 'P005', doctor: 'NEU02', priority: 'normal', note: '' },
  { patient: 'P006', doctor: 'NEU02', priority: 'normal', note: '' },
  { patient: 'P007', doctor: 'NPS01', priority: 'normal', note: '' },
  { patient: 'P008', doctor: 'NPS01', priority: 'normal', note: '' },
  { patient: 'P009', doctor: 'INF01', priority: 'normal', note: '' },
  { patient: 'P010', doctor: 'INF02', priority: 'normal', note: '' },
  { patient: 'P011', doctor: 'NPS02', priority: 'alta', note: 'L’administració ha de ser el 2 de febrer (D0).' },
  { patient: 'P012', doctor: 'NEU02', priority: 'normal', note: '' },
  { patient: 'P013', doctor: 'INF02', priority: 'normal', note: '' },
  { patient: 'P014', doctor: 'NPS02', priority: 'normal', note: 'Proves de memòria de la setmana 12 pendents.' },
  { patient: 'P015', doctor: 'INF01', priority: 'normal', note: '' },
  { patient: 'P016', doctor: 'INF02', priority: 'normal', note: 'Última visita de l’estudi.' },
]

/** Compartit amb el registre clínic (desplegable de professionals). */
export const doctorsStore = createStore(INITIAL_DOCTORS)
const cardsStore = createStore(INITIAL_CARDS)
const changesStore = createStore<Change[]>([
  { at: '2027-01-29T09:10', by: 'Coordinació', text: 'Dr. Marc Bosch passa a estar de baixa (baixa mèdica fins al 15 de febrer).' },
])

const STAGE_ORDER = ['Selecció', 'Basal', 'Setm. 4', 'Setm. 8', 'Setm. 12', 'Setm. 16', 'Setm. 20', 'Setm. 24']

/** El punt de l'estudi surt de les visites tancades de cada pacient, com a la resta de pantalles. */
function useStage(patient: string): string {
  const closed = useParticipants().data?.find((item) => item.id === patient)?.progress.closed ?? 0
  return STAGE_ORDER[Math.min(closed, STAGE_ORDER.length - 1)]!
}

function Load({ used, capacity }: { used: number; capacity: number }) {
  const ratio = used / capacity
  const tone = ratio > 1 ? 'bg-critical' : ratio === 1 ? 'bg-warning' : 'bg-brand'
  return (
    <div>
      <div className="flex items-baseline justify-between text-small">
        <span className="text-ink-soft">Volum de feina</span>
        <span className={cn('font-semibold', ratio > 1 && 'text-critical')}>
          {used} / {capacity} pacients
        </span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-line">
        <div className={cn('h-full rounded-full', tone)} style={{ width: `${Math.min(ratio, 1) * 100}%` }} />
      </div>
      {ratio > 1 && <p className="mt-1 text-small text-critical">Sobrecàrrega: convé repartir pacients.</p>}
    </div>
  )
}

function Stage({ patient }: { patient: string }) {
  const stage = useStage(patient)
  const index = STAGE_ORDER.indexOf(stage)
  return (
    <div>
      <p className="text-small text-ink-soft">
        Punt de l’estudi: <span className="font-semibold text-ink">{stage}</span>
      </p>
      <span className="mt-1 flex gap-[2px]" aria-hidden>
        {STAGE_ORDER.map((name, i) => (
          <span key={name} className={cn('h-1.5 flex-1 rounded-[2px]', i < index ? 'bg-brand' : i === index ? 'bg-brand-action' : 'bg-line')} />
        ))}
      </span>
    </div>
  )
}

export function DoctorsScreen() {
  const can = useCan()
  const { user, now } = useSession()
  const manage = can('doctors:manage')
  const doctors = useStore(doctorsStore)
  const cards = useStore(cardsStore)
  const changes = useStore(changesStore)
  const [editing, setEditing] = useState<Card | null>(null)
  const [section, setSection] = useState('all')
  const [over, setOver] = useState<string | null>(null)

  const nameOf = (id: string) => doctors.find((doctor) => doctor.id === id)?.name ?? id
  const log = (text: string) => changesStore.set((current) => [{ at: now, by: user.display_name, text }, ...current])
  const move = (patient: string, to: string, note?: string) => {
    const card = cards.find((item) => item.patient === patient)
    if (!card || card.doctor === to) return
    cardsStore.set((current) => current.map((item) => (item.patient === patient ? { ...item, doctor: to } : item)))
    log(`${patientLabel(patient)} passa de ${nameOf(card.doctor)} a ${nameOf(to)}.${note ? ` ${note}` : ''}`)
  }
  const toggleLeave = (doctor: Doctor) => {
    const leave = doctor.leave ? null : { from: now.slice(0, 10), reason: 'Baixa registrada per coordinació' }
    doctorsStore.set((current) => current.map((item) => (item.id === doctor.id ? { ...item, leave } : item)))
    log(leave ? `${doctor.name} passa a estar de baixa.` : `${doctor.name} torna a estar actiu.`)
  }

  const sections = [...new Set(doctors.map((doctor) => doctor.section))]
  const shown = doctors.filter((doctor) => section === 'all' || doctor.section === section)
  const onLeave = doctors.filter((doctor) => doctor.leave)
  const toReassign = cards.filter((card) => onLeave.some((doctor) => doctor.id === card.doctor))

  return (
    <Screen name="Gestió de metges">
      <ScreenTitle
        className="mb-3"
        detail="Direcció i coordinació: qui està de baixa, quanta feina té cada professional i en quin punt de l’estudi és cada pacient."
        actions={
          <Select value={section} onChange={(event) => setSection(event.target.value)} aria-label="Secció" className="w-56">
            <option value="all">Totes les seccions</option>
            {sections.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </Select>
        }
      >
        Gestió de metges
      </ScreenTitle>

      {toReassign.length > 0 && (
        <div className="mb-4 flex items-center gap-3 rounded-control bg-critical-bg px-4 py-3 text-critical">
          <UserX className="size-5 shrink-0" aria-hidden />
          <p className="text-item">
            {onLeave.map((doctor) => doctor.name).join(' i ')} {onLeave.length === 1 ? 'està' : 'estan'} de baixa:{' '}
            {toReassign.length === 1 ? 'hi ha 1 pacient' : `hi ha ${toReassign.length} pacients`} per reassignar:{' '}
            {toReassign.map((card) => patientLabel(card.patient)).join(', ')}.
          </p>
        </div>
      )}

      <p className="mb-3 text-small text-ink-soft">
        {manage
          ? 'Arrossegueu una targeta a un altre professional per delegar-li el pacient, o premeu el llapis per modificar-la.'
          : 'Només lectura.'}
      </p>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">
        {shown.map((doctor) => {
          const own = cards.filter((card) => card.doctor === doctor.id)
          return (
            <section
              key={doctor.id}
              aria-label={doctor.name}
              onDragOver={(event) => {
                if (!manage) return
                event.preventDefault()
                setOver(doctor.id)
              }}
              onDragLeave={() => setOver(null)}
              onDrop={(event) => {
                event.preventDefault()
                setOver(null)
                const patient = event.dataTransfer.getData('text/x-pacient')
                if (patient) move(patient, doctor.id)
              }}
              className={cn(
                'flex min-h-80 flex-col rounded-panel border bg-page p-3',
                doctor.leave ? 'border-critical/50' : 'border-line',
                over === doctor.id && 'border-brand bg-brand-soft',
              )}
            >
              <header className="mb-3 border-b border-line pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate text-item font-semibold">{doctor.name}</h2>
                    <p className="text-small text-ink-soft">
                      {doctor.section} · {doctor.resource}
                    </p>
                  </div>
                  {doctor.leave ? <StatusTag tone="critical">De baixa</StatusTag> : <StatusTag tone="confirmed">Actiu</StatusTag>}
                </div>
                {doctor.leave && <p className="mt-1 text-small text-critical">{doctor.leave.reason}</p>}
                <div className="mt-2">
                  <Load used={own.length} capacity={doctor.capacity} />
                </div>
                {manage && (
                  <Button variant="quiet" className="mt-2 h-7 gap-1 px-2 text-small" onClick={() => toggleLeave(doctor)}>
                    {doctor.leave ? <UserCheck className="size-3.5" aria-hidden /> : <UserX className="size-3.5" aria-hidden />}
                    {doctor.leave ? 'Donar d’alta' : 'Marcar de baixa'}
                  </Button>
                )}
              </header>
              <ul className="flex flex-col gap-2">
                {own.map((card) => (
                  <li
                    key={card.patient}
                    draggable={manage}
                    onDragStart={(event) => event.dataTransfer.setData('text/x-pacient', card.patient)}
                    className={cn(
                      'rounded-control border bg-surface p-2.5 shadow-sm',
                      card.priority === 'alta' ? 'border-l-4 border-l-critical border-line' : 'border-line',
                      manage && 'cursor-grab active:cursor-grabbing',
                    )}
                  >
                    <div className="flex items-start gap-1.5">
                      {manage && <GripVertical className="mt-0.5 size-4 shrink-0 text-ink-soft" aria-hidden />}
                      <div className="min-w-0 flex-1">
                        <Link to={`/participants/${card.patient}`} className="text-item hover:text-brand-action">
                          <span className="font-semibold">{card.patient}</span>{' '}
                          <span className="text-ink-soft">{PATIENT_NAMES[card.patient]}</span>
                        </Link>
                        <div className="mt-1.5">
                          <Stage patient={card.patient} />
                        </div>
                        {card.note && <p className="mt-1.5 text-small">{card.note}</p>}
                        {card.priority === 'alta' && <p className="mt-1 text-small font-semibold text-critical">Prioritat alta</p>}
                      </div>
                      {manage && (
                        <button
                          type="button"
                          aria-label={`Modificar la targeta de ${patientLabel(card.patient)}`}
                          onClick={() => setEditing(card)}
                          className="grid size-7 shrink-0 place-items-center rounded-control text-ink-soft hover:bg-page"
                        >
                          <Pencil className="size-3.5" aria-hidden />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
                {own.length === 0 && <li className="text-small text-ink-soft">Sense pacients assignats.</li>}
              </ul>
            </section>
          )
        })}
      </div>

      <section className="mt-7">
        <h2 className="mb-2 text-section">Canvis de la gestió</h2>
        <ul className="divide-y divide-line rounded-panel border border-line">
          {changes.map((change, index) => (
            <li key={`${change.at}-${index}`} className="flex gap-4 px-4 py-2.5">
              <span className="w-36 shrink-0 text-small text-ink-soft">{formatDayTime(change.at)}</span>
              <span className="w-28 shrink-0 text-small font-semibold">{change.by}</span>
              <span className="text-small">{change.text}</span>
            </li>
          ))}
        </ul>
      </section>

      {editing && (
        <EditCard
          card={editing}
          doctors={doctors}
          onClose={() => setEditing(null)}
          onSave={(next) => {
            cardsStore.set((current) => current.map((item) => (item.patient === next.patient ? { ...next, doctor: item.doctor } : item)))
            if (next.doctor !== editing.doctor) move(next.patient, next.doctor, next.note ? `Nota: ${next.note}` : undefined)
            else log(`Targeta de ${patientLabel(next.patient)} modificada.`)
            setEditing(null)
          }}
        />
      )}
    </Screen>
  )
}

function EditCard({
  card, doctors, onClose, onSave,
}: { card: Card; doctors: Doctor[]; onClose: () => void; onSave: (card: Card) => void }) {
  const [draft, setDraft] = useState(card)
  const stage = useStage(card.patient)
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>Modificar la targeta</DialogTitle>
        <DialogDescription>
          {patientLabel(card.patient)} · {stage}
        </DialogDescription>
        <form
          className="mt-4 flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            onSave(draft)
          }}
        >
          <Field label="Delegar a">
            {(props) => (
              <Select {...props} value={draft.doctor} onChange={(event) => setDraft({ ...draft, doctor: event.target.value })}>
                {doctors.map((doctor) => (
                  <option key={doctor.id} value={doctor.id} disabled={doctor.leave !== null}>
                    {doctor.name} · {doctor.section}
                    {doctor.leave ? ' (de baixa)' : ''}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Prioritat">
            {(props) => (
              <Select
                {...props}
                value={draft.priority}
                onChange={(event) => setDraft({ ...draft, priority: event.target.value as Card['priority'] })}
              >
                <option value="normal">Normal</option>
                <option value="alta">Alta</option>
              </Select>
            )}
          </Field>
          <Field label="Nota">
            {(props) => (
              <Textarea {...props} rows={3} value={draft.note} onChange={(event) => setDraft({ ...draft, note: event.target.value })} />
            )}
          </Field>
          <DialogFooter>
            <Button variant="secondary" onClick={onClose}>
              Cancel·lar
            </Button>
            <Button type="submit">Desar</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
