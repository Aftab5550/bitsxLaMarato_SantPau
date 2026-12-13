import { Check } from 'lucide-react'
import type { PortalVisit } from '@/api/portal-contract'
import { useConfirmVisit, usePortalCan, usePortalSession } from './api'
import { cn } from '@/lib/utils'
import { BigButton, SendError } from './components'
import { text } from './text'

/**
 * Confirmar tot el dia o desfer-ho. Només diu «confirmat» quan l'API ha respost.
 * `checkbox`: a Inici és una casella gran; marcar-la confirma i desmarcar-la ho desfà.
 */
export function ConfirmVisit({ visit, checkbox = false, label: question }: { visit: PortalVisit; checkbox?: boolean; label?: string }) {
  const { kind, label } = usePortalSession()
  const manages = usePortalCan('manage_appointments')
  const confirm = useConfirmVisit(visit.date)
  const { confirmed } = visit
  // Si li acaben de treure el permís, el botó marxa però ha de poder llegir per què no s'ha enviat.
  if (!visit.can_confirm && !confirmed) return <SendError error={confirm.error} />
  const action = kind === 'participant' ? text.confirm.button : text.confirm.buttonRelative
  if (checkbox) {
    const done = kind === 'participant' && confirmed?.by === label ? text.confirm.checked : confirmed && text.confirm.doneBy(confirmed.by)
    return (
      <div className="flex flex-col gap-3 print:hidden">
        <SendError error={confirm.error} />
        <label
          className={cn(
            'flex min-h-14 cursor-pointer items-center gap-3 rounded-control border-2 px-4 py-3 font-semibold',
            confirmed ? 'border-brand-action bg-brand-soft text-brand-strong' : 'border-line-strong bg-surface',
            (confirm.isPending || (confirmed && !manages)) && 'cursor-not-allowed',
          )}
        >
          <input
            type="checkbox"
            className="size-7 shrink-0 accent-brand-action"
            checked={confirmed !== null}
            disabled={confirm.isPending || (confirmed !== null && !manages)}
            onChange={(event) => confirm.mutate(event.target.checked)}
          />
          <span role={confirmed ? 'status' : undefined}>
            {confirm.isPending ? text.confirm.sending : (done || (kind === 'participant' ? (question ?? text.confirm.checkbox) : action))}
          </span>
        </label>
      </div>
    )
  }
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
