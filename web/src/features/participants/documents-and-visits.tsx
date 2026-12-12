import { doctorsStore } from '@/features/doctors/doctors-screen'
import { Eye, FileText, ClipboardPen } from 'lucide-react'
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

interface VisitRegistration {
  at: string
  by: string
  values: Record<string, string>
  complete: boolean
}

const FIELDS: { id: string; label: string; kind: 'text' | 'area' | 'select' | 'doctor'; options?: string[] }[] = [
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

/** Registre per pacient i fila del registre clínic. */
const registrations = createStore<Record<string, VisitRegistration>>({})

function RegisterDialog({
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
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogTitle>{readOnly ? 'Dades registrades' : 'Registrar la visita'}</DialogTitle>
        <DialogDescription>{title}</DialogDescription>
        {readOnly && initial ? (
          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3">
            {FIELDS.map((field) => (
              <div key={field.id} className={field.kind === 'area' ? 'col-span-2' : undefined}>
                <dt className="text-small text-ink-soft">{field.label}</dt>
                <dd className="text-item">{initial.values[field.id] || '—'}</dd>
              </div>
            ))}
            <div className="col-span-2 text-small text-ink-soft">
              Registrat per {initial.by}, {formatDayTime(initial.at)}
            </div>
          </dl>
        ) : (
          <form
            className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3"
            onSubmit={(event) => {
              event.preventDefault()
              onSave(values)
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
              <Button variant="secondary" onClick={() => onOpenChange(false)}>
                Cancel·lar
              </Button>
              <Button type="submit">Acabar la visita</Button>
            </DialogFooter>
          </form>
        )}
        {readOnly && (
          <DialogFooter>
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
            setMode(null)
          }}
        />
      )}
    </div>
  )
}
