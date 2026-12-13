import { jsPDF } from 'jspdf'
import { doctorsStore } from '@/features/doctors/doctors-screen'
import { Eye, FileText, ClipboardPen, Printer } from 'lucide-react'
import { useState } from 'react'
import type { Appointment, ClinicalRecord, Participant, Study } from '@/api/contract'
import { useSession } from '@/app/session'
import { Field } from '@/components/field'
import { StatusTag } from '@/components/status-tag'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { Input, Select, Textarea } from '@/components/ui/input'
import { formatDayTime } from '@/lib/dates'
import { createStore, useStore } from '@/lib/demo-store'
import { patientLabel } from '@/lib/patients'
import { cn } from '@/lib/utils'

const visitName = (study: Study, id: string) => study.visits.find((visit) => visit.id === id)?.name ?? id
const activityName = (study: Study, id: string) => study.activities.find((item) => item.id === id)?.name ?? id

// ---------- Document d'una prova feta ----------

/** Text d'exemple del document segons la prova. */
function documentBody(activity: string): string[] {
  const name = activity.toLowerCase()
  if (name.includes('pet')) return ['Captació cortical compatible amb dipòsit amiloide moderat.', 'SUVR global: 1,38.', 'Recomanació: revisar amb neurologia a la propera visita.']
  if (name.includes('resson')) return ['Sense lesions agudes.', 'Atròfia hipocampal lleu bilateral (Scheltens 1).', 'Sense microhemorràgies (ARIA-H negatiu).']
  if (name.includes('memòria') || name.includes('neuropsico')) return ['MMSE: 26/30.', 'FCSRT recordatori lliure total: 24.', 'Rendiment compatible amb deteriorament cognitiu lleu.']
  if (name.includes('analítica') || name.includes('constants')) return ['TA 128/78 mmHg, FC 72 bpm, pes 68 kg.', 'Hemograma i bioquímica dins de la normalitat.', 'Sense alteracions rellevants.']
  if (name.includes('consentiment')) return ['Consentiment informat signat pel pacient i el seu acompanyant.', 'Versió del document: 2.1.', 'Còpia lliurada al pacient.']
  return ['Prova feta segons el protocol.', 'Sense incidències.', 'Informe validat pel professional responsable.']
}

export function OpenDocument({ item, study, participant }: { item: Appointment; study: Study; participant: Participant }) {
  const [open, setOpen] = useState(false)
  const activity = activityName(study, item.activity_id)
  return (
    <>
      <Button variant="quiet" className="h-7 gap-1 px-2 text-small font-semibold" onClick={() => setOpen(true)}>
        <FileText className="size-3.5" aria-hidden />
        Obrir el document
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>{activity}</DialogTitle>
          <DialogDescription>
            {patientLabel(participant.id)} · {visitName(study, item.visit_id)} · {formatDayTime(item.start)}
          </DialogDescription>
          <div className="mt-4 rounded-control border border-line bg-page p-4">
            <p className="text-small font-semibold text-ink-soft">Informe (document d’exemple)</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-item">
              {documentBody(activity).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <p className="mt-3 text-small text-ink-soft">
              {item.validated ? `Validat per ${item.validated.by}, ${formatDayTime(item.validated.at)}` : 'Pendent de validar'}
            </p>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Tancar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

/** Totes les proves del pacient com a tasques: les fetes es poden obrir. */
export function TasksTable({ participant, study }: { participant: Participant; study: Study }) {
  const tasks = [...participant.appointments].sort((a, b) => a.start.localeCompare(b.start))
  if (tasks.length === 0) return null
  return (
    <section className="mt-6">
      <h3 className="mb-2 text-section">Tasques</h3>
      <table className="w-full table-fixed text-left">
        <thead>
          <tr className="border-b border-line text-small text-ink-soft">
            <th className="w-[34%] py-2 font-semibold">Prova</th>
            <th className="w-[18%] py-2 font-semibold">Visita</th>
            <th className="w-[18%] py-2 font-semibold">Data</th>
            <th className="py-2 font-semibold">Estat</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((item) => (
            <tr key={item.id} className="border-b border-line">
              <td className="py-2 text-item">{activityName(study, item.activity_id)}</td>
              <td className="py-2 text-small">{visitName(study, item.visit_id)}</td>
              <td className="py-2 text-small">{formatDayTime(item.start)}</td>
              <td className="py-2">
                {item.status === 'done' ? (
                  <span className="flex flex-wrap items-center gap-2">
                    <StatusTag tone="confirmed">Realitzada</StatusTag>
                    <OpenDocument item={item} study={study} participant={participant} />
                  </span>
                ) : item.status === 'cancelled' ? (
                  <StatusTag tone="neutral">Cancel·lada</StatusTag>
                ) : (
                  <StatusTag tone="info">Pendent</StatusTag>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

// ---------- Registre de la visita ----------

export interface VisitRegistration {
  at: string
  by: string
  values: Record<string, string>
  complete: boolean
}

export const FIELDS: { id: string; label: string; kind: 'text' | 'area' | 'select' | 'doctor'; options?: string[] }[] = [
  { id: 'professional', label: 'Professional que fa la visita', kind: 'doctor' },
  { id: 'ta', label: 'Tensió arterial (mmHg)', kind: 'text' },
  { id: 'fc', label: 'Freqüència cardíaca (bpm)', kind: 'text' },
  { id: 'pes', label: 'Pes (kg)', kind: 'text' },
  { id: 'ae', label: 'Esdeveniments adversos', kind: 'select', options: ['', 'Cap', 'Sí, nous', 'Sí, ja coneguts'] },
  { id: 'medicacio', label: 'Canvis de medicació', kind: 'select', options: ['', 'Sense canvis', 'Amb canvis'] },
  {
    id: 'seguent',
    label: 'Següent pas',
    kind: 'select',
    options: [
      '',
      'Programar la propera visita',
      'Esperar els resultats de les proves',
      'Revisar amb el metge investigador',
      'Validar l’elegibilitat',
      'Derivar a un altre servei',
      'Trucar al pacient',
      'Tancar la visita sense més accions',
    ],
  },
  { id: 'observacions', label: 'Observacions', kind: 'area' },
]

/** Genera i descarrega un PDF amb el registre de la visita tal com es veu a la finestra. */
function downloadRegistrationPdf(title: string, values: Record<string, string>, footer: string) {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' })
  const left = 18
  const width = 174
  let y = 22
  pdf.setFont('helvetica', 'bold').setFontSize(18).text('Registre de la visita', left, y)
  y += 8
  pdf.setFont('helvetica', 'normal').setFontSize(11).setTextColor(80, 80, 80).text(title, left, y)
  y += 10
  pdf.setTextColor(0, 0, 0)
  for (const field of FIELDS) {
    const lines = pdf.splitTextToSize(values[field.id] || '—', width - 70) as string[]
    const height = Math.max(8, lines.length * 5 + 3)
    if (y + height > 280) {
      pdf.addPage()
      y = 20
    }
    pdf.setDrawColor(190, 190, 190).setFillColor(242, 242, 242).rect(left, y, 66, height, 'FD').rect(left + 66, y, width - 66, height)
    pdf.setFont('helvetica', 'bold').setFontSize(10).text(pdf.splitTextToSize(field.label, 60) as string[], left + 2, y + 5.5)
    pdf.setFont('helvetica', 'normal').text(lines, left + 68, y + 5.5)
    y += height
  }
  if (footer) pdf.setFontSize(9).setTextColor(90, 90, 90).text(footer, left, y + 8)
  const name = title.split(' · ')[0]?.replace(/[^\w]+/g, '-') || 'visita'
  pdf.save(`registre-visita-${name}.pdf`)
}

/** Registre per pacient i fila del registre clínic. */
export const registrations = createStore<Record<string, VisitRegistration>>({})

export function RegisterDialog({
  open, onOpenChange, title, initial, readOnly, onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  initial: VisitRegistration | undefined
  readOnly: boolean
  onSave: (values: Record<string, string>) => void
}) {
  const [values, setValues] = useState<Record<string, string>>(initial?.values ?? {})
  const doctors = useStore(doctorsStore)
  const missing = FIELDS.filter((field) => !(values[field.id] ?? '').trim()).length
  const { user, now } = useSession()
  const [done, setDone] = useState<{ at: string; by: string } | null>(null)
  const shown = readOnly ? (initial ? { values: initial.values, at: initial.at, by: initial.by } : null) : done ? { values, ...done } : null
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogTitle>{shown ? (done ? 'Visita acabada' : 'Dades registrades') : 'Registrar la visita'}</DialogTitle>
        <DialogDescription>{title}</DialogDescription>
        {shown ? (
          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3">
            {FIELDS.map((field) => (
              <div key={field.id} className={field.kind === 'area' ? 'col-span-2' : undefined}>
                <dt className="text-small text-ink-soft">{field.label}</dt>
                <dd className="text-item">{shown.values[field.id] || '—'}</dd>
              </div>
            ))}
            <div className="col-span-2 text-small text-ink-soft">
              Registrat per {shown.by}, {formatDayTime(shown.at)}
            </div>
          </dl>
        ) : (
          <form
            className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3"
            onSubmit={(event) => {
              event.preventDefault()
              onSave(values)
              setDone({ at: now, by: user.display_name })
            }}
          >
            {FIELDS.map((field) => (
              <div key={field.id} className={field.kind === 'area' ? 'col-span-2' : undefined}>
                <Field label={field.label}>
                  {(props) =>
                    field.kind === 'area' ? (
                      <Textarea
                        {...props}
                        rows={3}
                        value={values[field.id] ?? ''}
                        onChange={(event) => setValues({ ...values, [field.id]: event.target.value })}
                      />
                    ) : field.kind === 'doctor' ? (
                      <Select
                        {...props}
                        value={values[field.id] ?? ''}
                        onChange={(event) => setValues({ ...values, [field.id]: event.target.value })}
                      >
                        <option value="">Tria el professional</option>
                        {doctors.map((doctor) => {
                          const label = `${doctor.name} · ${doctor.section}`
                          return (
                            <option key={doctor.id} value={label} disabled={doctor.leave !== null}>
                              {doctor.leave ? `${label} (de baixa)` : label}
                            </option>
                          )
                        })}
                      </Select>
                    ) : field.kind === 'select' ? (
                      <Select
                        {...props}
                        value={values[field.id] ?? ''}
                        onChange={(event) => setValues({ ...values, [field.id]: event.target.value })}
                      >
                        {field.options!.map((option) => (
                          <option key={option} value={option}>
                            {option || 'Tria una opció'}
                          </option>
                        ))}
                      </Select>
                    ) : (
                      <Input
                        {...props}
                        value={values[field.id] ?? ''}
                        onChange={(event) => setValues({ ...values, [field.id]: event.target.value })}
                      />
                    )
                  }
                </Field>
              </div>
            ))}
            <p className="col-span-2 text-small text-ink-soft">
              {missing === 0
                ? 'Tot omplert: en acabar, la visita quedarà com a registrada.'
                : `Falten ${missing} camps. Es pot desar, però la visita quedarà incompleta.`}
            </p>
            <DialogFooter className="col-span-2">
              <Button variant="secondary" className="gap-1.5" disabled title="Es pot imprimir en acabar la visita">
                <Printer className="size-4" aria-hidden />
                Imprimir
              </Button>
              <Button variant="secondary" onClick={() => onOpenChange(false)}>
                Cancel·lar
              </Button>
              <Button type="submit">Acabar la visita</Button>
            </DialogFooter>
          </form>
        )}
        {shown && (
          <DialogFooter>
            <Button
              className="gap-1.5"
              onClick={() => downloadRegistrationPdf(title, shown.values, `Registrat per ${shown.by}, ${formatDayTime(shown.at)}`)}
            >
              <Printer className="size-4" aria-hidden />
              Imprimir
            </Button>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Tancar
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}

/** Cel·la "Visita" del registre clínic: botó per registrar i, un cop fet, l'estat i el detall. */
export function VisitRegisterCell({ record, participant, study }: { record: ClinicalRecord; participant: Participant; study: Study }) {
  const { user, now } = useSession()
  const all = useStore(registrations)
  const key = `${participant.id}:${record.id}`
  const saved = all[key]
  const [mode, setMode] = useState<'edit' | 'view' | null>(null)
  const title = `${patientLabel(participant.id)} · ${visitName(study, record.visit_id)}`
  return (
    <div className="flex flex-col items-start gap-1 py-1.5">
      <span className="text-small">{visitName(study, record.visit_id)}</span>
      {!saved ? (
        <Button variant="secondary" className="h-7 gap-1 px-2 text-small" onClick={() => setMode('edit')}>
          <ClipboardPen className="size-3.5" aria-hidden />
          Registrar la visita
        </Button>
      ) : (
        <span className="flex flex-wrap items-center gap-1.5">
          <StatusTag tone={saved.complete ? 'confirmed' : 'pending'}>{saved.complete ? 'Registrada' : 'Incompleta'}</StatusTag>
          <Button variant="quiet" className="h-7 gap-1 px-2 text-small font-semibold" onClick={() => setMode('view')}>
            <Eye className="size-3.5" aria-hidden />
            Veure el registre
          </Button>
          {saved.values.seguent && (
            <span className="w-full text-small text-ink-soft">
              Següent pas: <span className="font-semibold text-ink">{saved.values.seguent}</span>
            </span>
          )}
          {!saved.complete && (
            <Button variant="quiet" className="h-7 px-2 text-small font-semibold" onClick={() => setMode('edit')}>
              Completar
            </Button>
          )}
        </span>
      )}
      {mode && (
        <RegisterDialog
          open
          onOpenChange={(open) => !open && setMode(null)}
          title={title}
          initial={saved}
          readOnly={mode === 'view'}
          onSave={(values) => {
            const complete = FIELDS.every((field) => (values[field.id] ?? '').trim() !== '')
            registrations.set((current) => ({ ...current, [key]: { at: now, by: user.display_name, values, complete } }))
          }}
        />
      )}
    </div>
  )
}

// ---------- Tancament de la visita ----------

/** Proves marcades com a fetes des de la fitxa (demo), per pacient, visita i prova. */
export const manualDone = createStore<Record<string, { at: string; by: string }>>({})
export const manualKey = (participant: string, visit: string, activity: string) => `${participant}:${visit}:${activity}`

/** Prova que tanca la visita: no compta com a requisit previ. */
const CLOSING = 'A10'

/**
 * Registre i tancament de la visita: només es pot registrar quan totes les proves prèvies
 * s'han fet, i en acabar es comprova que tot s'ha realitzat.
 */
export function VisitClosure({ participant, study, visitId, rows }: {
  participant: Participant
  study: Study
  visitId: string
  rows: { activity: { id: string; short_name: string }; appointment: Appointment | undefined }[]
}) {
  const { user, now } = useSession()
  const all = useStore(registrations)
  const manual = useStore(manualDone)
  const [mode, setMode] = useState<'edit' | 'view' | null>(null)
  const key = `${participant.id}:visita:${visitId}`
  const saved = all[key]
  const isDone = (row: (typeof rows)[number]) =>
    row.appointment?.status === 'done' || manual[manualKey(participant.id, visitId, row.activity.id)] !== undefined
  const previous = rows.filter((row) => row.activity.id !== CLOSING)
  const missing = previous.filter((row) => !isDone(row))
  const ready = missing.length === 0
  const title = `${patientLabel(participant.id)} · ${visitName(study, visitId)}`

  return (
    <section
      aria-labelledby="tancament"
      className={cn(
        'rounded-panel border px-4 py-3 self-start',
        saved?.complete ? 'border-brand bg-brand-soft' : ready ? 'border-brand' : 'border-line bg-surface',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 id="tancament" className="text-section">
            Registre i tancament de la visita
          </h3>
          <p className="text-small text-ink-soft">
            {saved?.complete
              ? `Visita registrada per ${saved.by}, ${formatDayTime(saved.at)}. Totes les proves s’han realitzat.`
              : ready
                ? 'Totes les proves prèvies estan fetes: ja es pot registrar la visita.'
                : `Abans de registrar la visita cal fer ${missing.length === 1 ? 'la prova que falta' : `les ${missing.length} proves que falten`}.`}
          </p>
        </div>
        {saved ? (
          <span className="flex items-center gap-2">
            <StatusTag tone={saved.complete ? 'confirmed' : 'pending'}>
              {saved.complete ? 'Visita completada' : 'Registre incomplet'}
            </StatusTag>
            <Button variant="quiet" className="h-8 gap-1 px-2 text-small font-semibold" onClick={() => setMode('view')}>
              <Eye className="size-3.5" aria-hidden />
              Veure el registre
            </Button>
            {!saved.complete && (
              <Button variant="secondary" className="h-8 px-2 text-small" onClick={() => setMode('edit')}>
                Completar
              </Button>
            )}
          </span>
        ) : (
          <Button disabled={!ready} onClick={() => setMode('edit')} className="gap-1.5">
            <ClipboardPen className="size-4" aria-hidden />
            Registrar la visita
          </Button>
        )}
      </div>
      <ul className="mt-3 grid gap-x-6 gap-y-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-1">
        {previous.map((row) => {
          const done = isDone(row)
          const byHand = manual[manualKey(participant.id, visitId, row.activity.id)]
          return (
            <li key={row.activity.id} className="flex items-center gap-2 text-small">
              <span
                aria-hidden
                className={cn(
                  'grid size-4.5 place-items-center rounded-full border text-[11px] font-bold',
                  done ? 'border-brand-action bg-brand-action text-white' : 'border-field bg-surface',
                )}
              >
                {done ? '✓' : ''}
              </span>
              <span className={cn('flex-1', !done && 'text-ink-soft')}>
                {row.activity.short_name}
                {byHand && <span className="text-ink-soft"> · marcada a mà</span>}
              </span>
              {!done && !saved && (
                <button
                  type="button"
                  onClick={() =>
                    manualDone.set((current) => ({
                      ...current,
                      [manualKey(participant.id, visitId, row.activity.id)]: { at: now, by: user.display_name },
                    }))
                  }
                  className="rounded-control border border-line px-2 py-0.5 text-small hover:border-brand"
                >
                  Marcar com a feta
                </button>
              )}
            </li>
          )
        })}
      </ul>
      {mode && (
        <RegisterDialog
          open
          onOpenChange={(open) => !open && setMode(null)}
          title={title}
          initial={saved}
          readOnly={mode === 'view'}
          onSave={(values) => {
            const complete = FIELDS.every((field) => (values[field.id] ?? '').trim() !== '')
            registrations.set((current) => ({ ...current, [key]: { at: now, by: user.display_name, values, complete } }))
            // En acabar el registre complet, la prova de tancament també queda feta.
            if (complete) {
              manualDone.set((current) => ({
                ...current,
                [manualKey(participant.id, visitId, CLOSING)]: { at: now, by: user.display_name },
              }))
            }
          }}
        />
      )}
    </section>
  )
}
