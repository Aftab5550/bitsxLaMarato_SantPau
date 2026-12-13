import { ShieldCheck } from 'lucide-react'
import { Link } from 'react-router'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { formatMinutes, accessLog, minutesOf, useNowMs } from '@/lib/access-log'
import { AccessTable } from '@/features/audit/access-table'
import { useStore } from '@/lib/demo-store'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/input'
import { useState } from 'react'

/** Dades d'exemple del tauler de Direcció. */
const KPIS = [
  { label: 'Estudis actius', value: '4' },
  { label: 'Reclutament', value: '74%' },
  { label: 'Compliment', value: '96,4%' },
  { label: 'Ús de recursos', value: '81%' },
]
const MONTHS = ['Jul', 'Ag', 'Set', 'Oct', 'Nov', 'Des']
const REAL = [40, 90, 130, 180, 245, 292]
const TARGET = [50, 100, 150, 200, 250, 300]
/** Reclutament acumulat per estudi, a la mateixa escala que la línia mitjana. */
const BY_STUDY = [
  [35, 80, 120, 165, 215, 249],
  [45, 95, 140, 185, 235, 255],
  [25, 50, 85, 120, 150, 180],
  [10, 25, 45, 65, 85, 105],
]
/** Cada estudi té color i forma, perquè les línies es distingeixin sense el color. */
const STUDIES = [
  { name: 'NEURO-RUTA 02 · Neurologia', percent: 83, color: 'var(--study-1)', mark: 'circle' },
  { name: 'ONC-024 · Oncologia', percent: 85, color: 'var(--study-2)', mark: 'square' },
  { name: 'CARD-012 · Cardiologia', percent: 60, color: 'var(--study-3)', mark: 'triangle' },
  { name: 'DERM-016 · Dermatologia', percent: 35, color: 'var(--study-4)', mark: 'diamond' },
] as const

const MARKS = {
  circle: 'M-4,0a4,4 0 1,0 8,0a4,4 0 1,0 -8,0',
  square: 'M-3.6,-3.6H3.6V3.6H-3.6Z',
  triangle: 'M0,-4.6L4.6,3.6H-4.6Z',
  diamond: 'M0,-5L5,0L0,5L-5,0Z',
}

export function DirectionHeaderActions() {
  const [centre, setCentre] = useState('tots')
  return (
    <>
      <Select aria-label="Centre" value={centre} onChange={(event) => setCentre(event.target.value)} className="w-44">
        <option value="tots">Tots els centres</option>
        <option value="A">Edifici A</option>
        <option value="B">Edifici B</option>
      </Select>
      <TraceButton />
      <Button asChild>
        <Link to="/estudis">Veure informes</Link>
      </Button>
    </>
  )
}

export function DirectionDashboard() {
  return (
    <div className="mb-6 space-y-4">
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3">
        {KPIS.map((kpi) => (
          <li key={kpi.label} className="rounded-panel border border-line bg-surface px-4 py-3">
            <p className="text-item text-ink-soft">{kpi.label}</p>
            <p className="mt-1 text-[40px] leading-[48px] font-bold text-ink">{kpi.value}</p>
          </li>
        ))}
      </ul>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section aria-labelledby="evolucio" className="rounded-panel border border-line bg-surface px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="evolucio" className="text-section">
              Evolució del reclutament
            </h2>
          </div>
          <div className="flex items-center gap-4">
            <div className="min-w-0 flex-1">
              <RecruitmentChart />
            </div>
            <ul aria-label="Llegenda" className="w-44 shrink-0 space-y-2 text-small">
              {STUDIES.map((study) => (
                <li key={study.name} className="flex items-center gap-2">
                  <svg aria-hidden viewBox="-10 -6 20 12" className="h-3 w-5 shrink-0">
                    <path d="M-10,0H10" stroke={study.color} strokeWidth="2" />
                    <path d={MARKS[study.mark]} fill={study.color} />
                  </svg>
                  <span className="min-w-0 truncate" title={study.name}>
                    {study.name.split(' · ')[0]}
                  </span>
                </li>
              ))}
              <li className="flex items-center gap-2 border-t border-line pt-2">
                <span aria-hidden className="w-5 shrink-0 bg-ink" style={{ height: 4 }} />
                Mitjana (real)
              </li>
              <li className="flex items-center gap-2">
                <span aria-hidden className="w-5 shrink-0 border-t-2 border-dashed border-line-strong" />
                Objectiu
              </li>
            </ul>
          </div>
        </section>
        <section aria-labelledby="seguiment" className="rounded-panel border border-line bg-surface px-4 py-3">
          <h2 id="seguiment" className="text-section">
            Seguiment d’estudis
          </h2>
          <ul className="mt-2 divide-y divide-line">
            {STUDIES.map((study) => (
              <li key={study.name} className="flex items-center gap-3 py-2.5">
                <svg aria-hidden viewBox="-6 -6 12 12" className="size-5 shrink-0">
                  <path d={MARKS[study.mark]} fill={study.color} />
                </svg>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-item">{study.name}</span>
                  <span className="mt-1 flex items-center gap-2">
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-unavailable">
                      <span className="block h-full" style={{ width: `${study.percent}%`, background: study.color }} />
                    </span>
                    <span className="text-small text-ink-soft">{study.percent}% de l’objectiu</span>
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <p className="flex justify-between text-small text-ink-soft">
        <span>Última actualització: 10.25</span>
        <span>Dades d’exemple</span>
      </p>
    </div>
  )
}

function RecruitmentChart() {
  const width = 560
  const height = 240
  const left = 40
  const right = 16
  const top = 14
  const bottom = 30
  const x = (index: number) => left + (index * (width - left - right)) / (MONTHS.length - 1)
  const y = (value: number) => top + (1 - value / 300) * (height - top - bottom)
  const path = (values: number[]) => values.map((value, index) => `${index ? 'L' : 'M'}${x(index)},${y(value)}`).join(' ')
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="mt-2 w-full"
      role="img"
      aria-label={`Reclutament real de juliol a desembre: ${REAL.join(', ')}. Objectiu: ${TARGET.join(', ')}. Quatre línies més, una per estudi.`}
    >
      {[0, 100, 200, 300].map((tick) => (
        <g key={tick}>
          <line x1={left} x2={width - right} y1={y(tick)} y2={y(tick)} stroke="var(--color-line)" />
          <text x={left - 8} y={y(tick) + 4} textAnchor="end" fontSize="12" fill="var(--color-ink-soft)">
            {tick}
          </text>
        </g>
      ))}
      {MONTHS.map((month, index) => (
        <text key={month} x={x(index)} y={height - 8} textAnchor="middle" fontSize="12" fill="var(--color-ink-soft)">
          {month}
        </text>
      ))}
      {BY_STUDY.map((values, index) => (
        <g key={STUDIES[index]!.name}>
          <path d={path(values)} fill="none" stroke={STUDIES[index]!.color} strokeWidth="2" strokeLinejoin="round" />
          {values.map((value, point) => (
            <path key={point} d={MARKS[STUDIES[index]!.mark]} transform={`translate(${x(point)} ${y(value)})`} fill={STUDIES[index]!.color}>
              <title>{`${STUDIES[index]!.name} · ${MONTHS[point]}: ${value}`}</title>
            </path>
          ))}
        </g>
      ))}
      <path d={path(TARGET)} fill="none" stroke="var(--color-line-strong)" strokeWidth="2.5" strokeDasharray="6 5" />
      <path d={path(REAL)} fill="none" stroke="var(--color-ink)" strokeWidth="3.5" strokeLinejoin="round" />
      {REAL.map((value, index) => (
        <circle key={index} cx={x(index)} cy={y(value)} r="3.5" fill="var(--color-ink)">
          <title>{`${MONTHS[index]}: ${value} (objectiu ${TARGET[index]})`}</title>
        </circle>
      ))}
    </svg>
  )
}

/** Traçabilitat d'accessos: qui ha entrat a l'aplicació, quan i quant de temps ha estat dins. */
function TraceButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="secondary" className="gap-1.5" onClick={() => setOpen(true)}>
        <ShieldCheck className="size-4" aria-hidden />
        Traçabilitat
      </Button>
      {open && <TraceDialog onClose={() => setOpen(false)} />}
    </>
  )
}

function TraceDialog({ onClose }: { onClose: () => void }) {
  const entries = useStore(accessLog)
  const nowMs = useNowMs()
  const total = entries.reduce((sum, entry) => sum + minutesOf(entry, nowMs), 0)
  return (
    <Dialog open onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogTitle>Traçabilitat d’accessos</DialogTitle>
        <DialogDescription>
          Qui ha entrat a l’aplicació, a quina hora i quant de temps hi ha estat. {entries.length} accessos, {formatMinutes(total)} en total.
        </DialogDescription>
        <div className="mt-4 max-h-[60vh] overflow-y-auto">
          <AccessTable />
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Tancar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
