import type { CapacityResource, CapacityRisk } from '@/api/contract'
import { useIncident } from '@/api/incidents'
import { StatusTag } from '@/components/status-tag'
import { ActionControl } from '@/features/incidents/suggested-actions'
import { ca } from '@/i18n/ca'
import { equipmentName } from './summary'

const text = ca.capacity

interface RisksProps {
  risks: readonly CapacityRisk[]
  resources: readonly CapacityResource[]
}

export function Risks({ risks, resources }: RisksProps) {
  if (risks.length === 0) {
    return (
      <section>
        <StatusTag tone="confirmed">{text.noRisks}</StatusTag>
        <p className="mt-3 text-ink-soft">{text.noRisksDetail}</p>
      </section>
    )
  }
  return (
    <section>
      <StatusTag tone="critical">{text.risks(risks.length)}</StatusTag>
      <ul className="mt-3.5 flex flex-col gap-6">
        {risks.map((risk) => {
          const resource = resources.find((item) => item.resource_id === risk.resource_id)
          return (
            <li key={`${risk.participant_id}-${risk.resource_id}`}>
              <h2 className="text-section">
                {text.riskTitle(risk.participant_id, equipmentName(resource?.name ?? risk.resource_id))}
              </h2>
              <p className="mt-3 text-ink-soft">{risk.detail}</p>
              {risk.incident_id && <RiskActions risk={risk} incidentId={risk.incident_id} />}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Les accions es registren a l'imprevist: aquí i a Resoldre surt el mateix estat. */
function RiskActions({ risk, incidentId }: { risk: CapacityRisk; incidentId: string }) {
  const incident = useIncident(incidentId)
  if (!incident.data) return null
  return (
    <div className="mt-3.5 flex flex-wrap items-center gap-2">
      {risk.actions.map((action) => (
        <ActionControl key={action.kind} incident={incident.data} action={action} />
      ))}
    </div>
  )
}
