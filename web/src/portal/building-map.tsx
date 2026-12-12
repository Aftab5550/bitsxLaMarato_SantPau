import { cn } from '@/lib/utils'
import { text } from './text'

const PLACES = [
  { id: 'A', x: 10 },
  { id: 'B', x: 180 },
] as const

/** Esquema d'exemple: l'edifici on ha d'anar, ple. El text de sobre ja ho diu amb paraules. */
export function BuildingMap({ buildings }: { buildings: readonly ('A' | 'B')[] }) {
  return (
    <figure className="mt-3">
      <svg viewBox="0 0 320 170" className="w-full max-w-100" aria-hidden>
        {PLACES.map(({ id, x }) => {
          const here = buildings.includes(id)
          return (
            <g key={id}>
              <path
                d={`M160 138 V112 H${x + 65} V86`}
                className={cn('fill-none', here ? 'stroke-brand-action' : 'stroke-line-strong')}
                strokeWidth={here ? 5 : 2}
                strokeDasharray={here ? undefined : '5 5'}
              />
              <rect
                x={x}
                y={8}
                width={130}
                height={76}
                rx={6}
                strokeWidth={2}
                className={here ? 'fill-brand-action stroke-brand-action' : 'fill-surface stroke-line-strong'}
              />
              <text
                x={x + 65}
                y={53}
                textAnchor="middle"
                fontSize={20}
                fontWeight={600}
                className={here ? 'fill-white' : 'fill-ink-soft'}
              >
                {text.visit.building([id])}
              </text>
            </g>
          )
        })}
        <text x={160} y={160} textAnchor="middle" fontSize={18} fontWeight={600} className="fill-ink">
          {text.visit.entrance}
        </text>
      </svg>
      <figcaption className="text-ink-soft">{text.visit.mapExample}</figcaption>
    </figure>
  )
}
