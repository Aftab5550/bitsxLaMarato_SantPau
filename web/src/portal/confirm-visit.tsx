import { Check } from 'lucide-react'
import type { PortalVisit } from '@/api/portal-contract'
import { useConfirmVisit, usePortalCan, usePortalSession } from './api'
import { BigButton, SendError } from './components'
import { text } from './text'

/** Confirmar tot el dia o desfer-ho. Només diu «confirmat» quan l'API ha respost. */
export function ConfirmVisit({ visit }: { visit: PortalVisit }) {
  const { kind, label } = usePortalSession()
  const manages = usePortalCan('manage_appointments')
  const confirm = useConfirmVisit(visit.date)
  const { confirmed } = visit
  // Si li acaben de treure el permís, el botó marxa però ha de poder llegir per què no s'ha enviat.
  if (!visit.can_confirm && !confirmed) return <SendError error={confirm.error} />
  const action = kind === 'participant' ? text.confirm.button : text.confirm.buttonRelative
  return (
    <div className="flex flex-col gap-3 print:hidden">
      <SendError error={confirm.error} />
      {confirmed ? (
        <>
          <p role="status" className="flex items-start gap-2 font-semibold text-brand-strong">
            <Check className="mt-0.5 size-6 shrink-0" aria-hidden />
            {kind === 'participant' && confirmed.by === label ? text.confirm.done : text.confirm.doneBy(confirmed.by)}
          </p>
          {manages && (
            <BigButton variant="quiet" disabled={confirm.isPending} onClick={() => confirm.mutate(false)}>
              {confirm.isPending ? text.confirm.sending : text.confirm.undo}
            </BigButton>
          )}
        </>
      ) : (
        <BigButton disabled={confirm.isPending} onClick={() => confirm.mutate(true)}>
          {confirm.isPending ? text.confirm.sending : action}
        </BigButton>
      )}
    </div>
  )
}
