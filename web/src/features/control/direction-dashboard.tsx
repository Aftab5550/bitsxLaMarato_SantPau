import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/input'
import { useState } from 'react'

/** Dades d'exemple del tauler de Direcció. */
const KPIS = [
  { label: 'Estudis actius', value: '24' },
  { label: 'Reclutament', value: '74%' },
  { label: 'Compliment', value: '96,4%' },
  { label: 'Ús de recursos', value: '81%' },
]
const MONTHS = ['Jul', 'Ag', 'Set', 'Oct', 'Nov', 'Des']
const REAL = [40, 90, 130, 180, 245, 292]
const TARGET = [50, 100, 150, 200, 250, 300]
const STUDIES = [
  { name: 'NEURO-RUTA 02 · Neurologia', percent: 83, color: 'var(--color-brand)' },
  { name: 'ONC-024 · Oncologia', percent: 85, color: 'var(--color-brand-action)' },
  { name: 'CARD-012 · Cardiologia', percent: 60, color: 'var(--color-info)' },
  { name: 'DERM-016 · Dermatologia', percent: 35, color: 'var(--color-warning)' },
]

export function DirectionHeaderActions() {
  const [centre, setCentre] = useState('tots')
  return (
    <>
      <Select aria-label="Centre" value={centre} onChange={(event) => setCentre(event.target.value)} className="w-44">
        <option value="tots">Tots els centres</option>
        <option value="A">Edifici A</option>
        <option value="B">Edifici B</option>
      </Select>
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
            <ul className="flex gap-4 text-small text-ink-soft">
              <li className="flex items-center gap-1.5">
                <span aria-hidden className="h-0.5 w-5 bg-brand-action" />
                Real
              </li>
              <li className="flex items-center gap-1.5">
                <span aria-hidden className="w-5 border-t-2 border-dashed border-line-strong" />
                Objectiu
              </li>
            </ul>
          </div>
          <RecruitmentChart />
        </section>
        <section aria-labelledby="seguiment" className="rounded-panel border border-line bg-surface px-4 py-3">
          <h2 id="seguiment" className="text-section">
            Seguiment d’estudis
          </h2>
          <ul className="mt-2 divide-y divide-line">
            {STUDIES.map((study) => (
              <li key={study.name} className="flex items-center gap-3 py-2.5">
                <span aria-hidden className="size-3.5 shrink-0 rounded-full" style={{ background: study.color }} />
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
      aria-label={`Reclutament real de juliol a desembre: ${REAL.join(', ')}. Objectiu: ${TARGET.join(', ')}.`}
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
      <path d={path(TARGET)} fill="none" stroke="var(--color-line-strong)" strokeWidth="2.5" strokeDasharray="6 5" />
      <path d={path(REAL)} fill="none" stroke="var(--color-brand-action)" strokeWidth="3" strokeLinejoin="round" />
      {REAL.map((value, index) => (
        <circle key={index} cx={x(index)} cy={y(value)} r="3.5" fill="var(--color-brand-action)">
          <title>{`${MONTHS[index]}: ${value} (objectiu ${TARGET[index]})`}</title>
        </circle>
      ))}
    </svg>
  )
}
