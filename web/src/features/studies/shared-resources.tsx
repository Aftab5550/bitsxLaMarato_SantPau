import type { ResourceDemand, StudyImportPreview } from '@/api/contract'
import { StatusTag, type Tone } from '@/components/status-tag'
import { equipmentName } from '@/features/capacity/summary'
import { ca } from '@/i18n/ca'
import { formatInMonth } from '@/lib/dates'
import { cn } from '@/lib/utils'

const text = ca.studyImport
const FIT_TONE: Record<ResourceDemand['fit'], Tone> = { ok: 'confirmed', no_fit: 'critical', unknown: 'preventive' }
const isShort = (resource: ResourceDemand, slots: number) => slots < (resource.needed_slots ?? 0)

function fitText(resource: ResourceDemand) {
  const short = resource.free.find((item) => isShort(resource, item.slots))
  return resource.fit === 'no_fit' && short ? text.noFitIn(formatInMonth(short.from)) : text.fit[resource.fit]
}

/** Si l'estudi nou cap als equips que ja fan servir els estudis actius. Ho calcula l'API. */
export function SharedResources({ preview, activeStudies }: { preview: StudyImportPreview; activeStudies: string[] }) {
  const { shared_resources: resources, study } = preview
  const clashes = resources.filter((item) => item.fit === 'no_fit').map((item) => equipmentName(item.name))
  const months = [...new Set(resources.flatMap((item) => item.free.map((free) => free.from.slice(0, 7))))].sort()
  return (
    <>
      <h2 className="text-section">
        {clashes.length > 0 && activeStudies.length > 0 ? text.clash(activeStudies, clashes) : text.shared}
      </h2>
      <p className="mt-3 text-small text-ink-soft">
        {text.sharedDetail(study.name, months.map((month) => formatInMonth(`${month}-01`)))}
      </p>
      <ul className="mt-4 flex flex-col gap-4.5">
        {resources.map((resource) => (
          <li key={resource.resource_id} className="rounded-control border border-line bg-surface p-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-item">{resource.name}</h3>
              <StatusTag tone={FIT_TONE[resource.fit]}>{fitText(resource)}</StatusTag>
            </div>
            <dl className="mt-1.5 flex flex-col gap-2 text-small empty:hidden">
              {resource.needed_slots !== null && (
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-soft">{text.needed}</dt>
                  <dd className="font-semibold">{text.slots(resource.needed_slots)}</dd>
                </div>
              )}
              {resource.free.map((free) => (
                <div key={free.label} className="flex justify-between gap-3">
                  <dt className="text-ink-soft">{free.label}</dt>
                  <dd className={cn('font-semibold', isShort(resource, free.slots) && 'text-critical')}>{free.slots}</dd>
                </div>
              ))}
            </dl>
            {resource.note && <p className="mt-1.5 text-small text-ink-soft">{resource.note}</p>}
          </li>
        ))}
      </ul>
    </>
  )
}
