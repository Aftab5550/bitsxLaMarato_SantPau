import { Check, FileText } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { Screen, ScreenTitle } from '@/components/screen'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const TITLE = 'Petició d’inclusió d’estudi'
const STEPS = ['Sol·licitud', 'Revisió', 'Enviada']
const BACK = { to: '/estudis', label: 'Estudis' }
const DEPARTMENTS = ['Neurologia', 'Medicina Nuclear', 'Radiologia', 'Farmàcia hospitalària']

type Form = {
  name: string
  promoter: string
  protocol: string
  version: string
  department: string
  participants: string
  start: string
  notes: string
  file: string
}
const EMPTY: Form = {
  name: '', promoter: '', protocol: '', version: '', department: 'Neurologia', participants: '', start: '', notes: '', file: '',
}
const LABELS: [keyof Form, string][] = [
  ['name', 'Nom de l’estudi'],
  ['promoter', 'Promotor'],
  ['protocol', 'Codi del protocol'],
  ['version', 'Versió'],
  ['department', 'Servei responsable'],
  ['participants', 'Participants previstos'],
  ['start', 'Inici sol·licitat'],
  ['notes', 'Observacions'],
  ['file', 'Protocol adjunt'],
]
const FOLLOW = [
  'Recepció de la petició',
  'Validació de la capacitat d’equips i sales',
  'Revisió pel responsable i la direcció',
  'Resposta i, si s’aprova, alta de l’estudi',
]

function Steps({ current }: { current: number }) {
  return (
    <ol aria-label="Passos de la petició" className="mb-5 flex items-center gap-2.5">
      {STEPS.map((step, index) => (
        <li key={step} aria-current={index === current ? 'step' : undefined} className="flex items-center gap-2.5">
          {index > 0 && <span aria-hidden className="h-px w-12 bg-line-strong" />}
          <span
            aria-hidden
            className={cn(
              'grid size-6.5 place-items-center rounded-full border text-small font-semibold',
              index < current && 'border-brand-action bg-brand-action text-white',
              index === current && 'border-brand-action bg-brand-soft text-brand-strong',
              index > current && 'border-line-strong text-ink-soft',
            )}
          >
            {index < current ? <Check className="size-4" /> : index + 1}
          </span>
          <span className={cn('text-item', index === current && 'text-brand-action', index > current && 'text-ink-soft')}>{step}</span>
        </li>
      ))}
    </ol>
  )
}

const inputClass = 'mt-1 w-full rounded-control border border-line-strong bg-white px-3 py-2 text-item'

/** Petició d'inclusió d'estudi: procés simulat. No s'importa ni es crea res. */
export function RequestScreen() {
  const [step, setStep] = useState(0)
  const [form, setForm] = useState<Form>(EMPTY)
  const [error, setError] = useState<string>()
  const [ref] = useState(() => `PIE-2027-${String(Math.floor(100 + Math.random() * 900))}`)
  const input = useRef<HTMLInputElement>(null)
  const set = (key: keyof Form, value: string) => setForm((prev) => ({ ...prev, [key]: value }))

  const next = () => {
    if (!form.name.trim()) return setError('Indica el nom de l’estudi.')
    if (!form.promoter.trim()) return setError('Indica el promotor.')
    if (form.participants && !/^\d+$/.test(form.participants)) return setError('Els participants previstos han de ser un número.')
    setError(undefined)
    setStep(1)
  }

  return (
    <Screen name={TITLE}>
      <ScreenTitle back={BACK} className="mb-5">
        {TITLE}
      </ScreenTitle>
      <Steps current={step} />
      <p className="mb-4 max-w-prose rounded-control bg-brand-soft px-4 py-2.5 text-small text-ink-soft">
        Procés simulat: serveix per veure com anirà la petició. Si l’estudi ja està aprovat i en teniu el fitxer,{' '}
        <Link to="/estudis/importar?fitxer" className="font-semibold text-brand-strong underline">
          pugeu-lo i reviseu-ne l’encaix
        </Link>
        .
      </p>

      {step === 0 && (
        <section className="max-w-200 rounded-panel border border-line bg-page p-6">
          <h2 className="text-section">Dades de l’estudi que es vol incloure</h2>
          <form
            noValidate
            className="mt-4 grid grid-cols-2 gap-x-5 gap-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              next()
            }}
          >
            <label className="text-item">
              Nom de l’estudi
              <input className={inputClass} value={form.name} onChange={(e) => set('name', e.target.value)} />
            </label>
            <label className="text-item">
              Promotor
              <input className={inputClass} value={form.promoter} onChange={(e) => set('promoter', e.target.value)} />
            </label>
            <label className="text-item">
              Codi del protocol
              <input className={inputClass} value={form.protocol} onChange={(e) => set('protocol', e.target.value)} />
            </label>
            <label className="text-item">
              Versió
              <input className={inputClass} value={form.version} onChange={(e) => set('version', e.target.value)} />
            </label>
            <label className="text-item">
              Servei responsable
              <select className={inputClass} value={form.department} onChange={(e) => set('department', e.target.value)}>
                {DEPARTMENTS.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </label>
            <label className="text-item">
              Participants previstos
              <input className={inputClass} inputMode="numeric" value={form.participants} onChange={(e) => set('participants', e.target.value)} />
            </label>
            <label className="text-item">
              Inici sol·licitat
              <input type="month" className={inputClass} value={form.start} onChange={(e) => set('start', e.target.value)} />
            </label>
            <div className="text-item">
              Protocol (opcional)
              <div className="mt-1 flex items-center gap-2">
                <Button type="button" variant="secondary" onClick={() => input.current?.click()}>
                  Adjuntar el protocol
                </Button>
                <span className="truncate text-small text-ink-soft">{form.file || 'Cap fitxer adjuntat'}</span>
                <input
                  ref={input}
                  type="file"
                  hidden
                  onChange={(e) => {
                    set('file', e.target.files?.[0]?.name ?? '')
                    e.target.value = ''
                  }}
                />
              </div>
            </div>
            <label className="col-span-2 text-item">
              Observacions
              <textarea className={cn(inputClass, 'min-h-20')} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
            </label>
            <div className="col-span-2 flex items-center justify-between gap-4">
              <p role="alert" className="text-small text-critical">
                {error}
              </p>
              <Button type="submit">Continuar a la revisió</Button>
            </div>
          </form>
        </section>
      )}

      {step === 1 && (
        <section className="max-w-200 rounded-panel border border-line bg-page p-6">
          <h2 className="text-section">Revisa la petició abans d’enviar-la</h2>
          <dl className="mt-4 grid grid-cols-[200px_minmax(0,1fr)] gap-x-4 gap-y-2.5">
            {LABELS.map(([key, label]) => (
              <div key={key} className="contents">
                <dt className="text-ink-soft">{label}</dt>
                <dd className="break-words">{form[key] || '—'}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-6 flex justify-between gap-3">
            <Button variant="secondary" onClick={() => setStep(0)}>
              Tornar a editar
            </Button>
            <Button onClick={() => setStep(2)}>Enviar la petició</Button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="max-w-200 rounded-panel border border-line bg-page p-6">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-full bg-brand-action text-white">
              <Check className="size-5" />
            </span>
            <div>
              <h2 className="text-section">Petició enviada</h2>
              <p className="text-ink-soft">
                <FileText aria-hidden className="mr-1 inline size-4" />
                {ref} · {form.name} · Estat: Pendent d’aprovació
              </p>
            </div>
          </div>
          <h3 className="mt-5 mb-2 text-item font-semibold">Què passarà ara</h3>
          <ol className="flex flex-col gap-1.5">
            {FOLLOW.map((item, i) => (
              <li key={item} className="flex items-center gap-2.5">
                <span
                  className={cn(
                    'grid size-5.5 place-items-center rounded-full border text-small',
                    i === 0 ? 'border-brand-action bg-brand-action text-white' : 'border-line-strong text-ink-soft',
                  )}
                >
                  {i === 0 ? <Check className="size-3.5" /> : i + 1}
                </span>
                <span className={i === 0 ? '' : 'text-ink-soft'}>{item}</span>
              </li>
            ))}
          </ol>
          <div className="mt-6 flex gap-3">
            <Link to="/estudis" className={buttonVariants({})}>
              Tornar a Estudis
            </Link>
            <Button
              variant="secondary"
              onClick={() => {
                setForm(EMPTY)
                setStep(0)
              }}
            >
              Fer una altra petició
            </Button>
          </div>
        </section>
      )}
    </Screen>
  )
}
