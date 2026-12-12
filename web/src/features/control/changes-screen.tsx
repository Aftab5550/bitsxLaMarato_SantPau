import { useState } from 'react'
import { useAudit } from '@/api/audit'
import type { AuditEntry } from '@/api/contract'
import { useSession } from '@/app/session'
import { EmptyState, LoadingState, QueryView } from '@/components/data-states'
import { Screen, ScreenTitle } from '@/components/screen'
import { Checkbox } from '@/components/ui/checkbox'
import { Segmented } from '@/components/ui/segmented'
import { formatDayMonth, formatDayTime, formatTime } from '@/lib/dates'
import { createStore, useStore } from '@/lib/demo-store'
import { withPatientNames } from '@/lib/patients'
import { cn } from '@/lib/utils'

export interface Check {
  entry: string
  title: string
  by: string
  at: string
  ok: boolean
}

/** Comprovacions personals de cada canvi (OK), amb el seu històric. */
export const checksStore = createStore<Check[]>([])

/** Darrera comprovació de cada canvi per a una persona. */
export function okOf(checks: readonly Check[], by: string): Map<string, Check> {
  const map = new Map<string, Check>()
  for (const check of checks) if (check.by === by) map.set(check.entry, check)
  return new Map([...map].filter(([, check]) => check.ok))
}

const clock = (day: string) => {
  const date = new Date()
  return `${day}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

export function ChangesScreen() {
  const { user, now } = useSession()
  const audit = useAudit()
  const checks = useStore(checksStore)
  const [filter, setFilter] = useState<'pending' | 'all'>('pending')
  const ok = okOf(checks, user.display_name)
  const mine = checks.filter((check) => check.by === user.display_name).toReversed()
  const when = (at: string) => (at.slice(0, 7) === now.slice(0, 7) ? formatDayTime(at) : `${formatDayMonth(at)}, ${formatTime(at)}`)

  const toggle = (entry: AuditEntry, value: boolean) =>
    checksStore.set((current) => [
      ...current,
      { entry: entry.id, title: withPatientNames(entry.title), by: user.display_name, at: clock(now.slice(0, 10)), ok: value },
    ])

  return (
    <Screen name="Canvis">
      <ScreenTitle
        back={{ to: '/', label: 'Centre de control' }}
        detail="Tots els canvis fets a l’aplicació. Marqueu OK quan hàgiu comprovat cada canvi: queda registrat."
      >
        Canvis
      </ScreenTitle>
      <QueryView query={audit} loading={<LoadingState rows={8} />}>
        {(list) => {
          const pending = list.filter((entry) => !ok.has(entry.id))
          const shown = filter === 'pending' ? pending : list
          return (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <Segmented
                  label="Mostrar"
                  value={filter}
                  options={[
                    { value: 'pending', label: `Per comprovar (${pending.length})` },
                    { value: 'all', label: `Tots (${list.length})` },
                  ]}
                  onChange={setFilter}
                />
                <p className="text-small text-ink-soft">
                  {list.length - pending.length} de {list.length} comprovats per {user.display_name}
                </p>
              </div>
              {shown.length === 0 ? (
                <EmptyState title="Tots els canvis estan comprovats" />
              ) : (
                <ul className="divide-y divide-line rounded-panel border border-line bg-surface">
                  {shown.map((entry) => {
                    const check = ok.get(entry.id)
                    return (
                      <li key={entry.id} className={cn('flex items-start gap-3 px-4 py-2.5', check && 'bg-brand-soft/60')}>
                        <Checkbox
                          id={`ok-${entry.id}`}
                          checked={check !== undefined}
                          onCheckedChange={(value) => toggle(entry, value === true)}
                          aria-label={`Comprovat: ${entry.title}`}
                          className="mt-0.5"
                        />
                        <label htmlFor={`ok-${entry.id}`} className="min-w-0 flex-1 cursor-pointer">
                          <span className="block text-item">{withPatientNames(entry.title)}</span>
                          <span className="block text-small text-ink-soft">
                            {when(entry.at)} · {entry.actor}
                            {entry.detail ? ` · ${withPatientNames(entry.detail)}` : ''}
                            {entry.reason && !entry.detail.toLowerCase().includes(entry.reason.toLowerCase()) ? ` · Motiu: ${entry.reason}` : ''}
                          </span>
                        </label>
                        {check ? (
                          <span className="shrink-0 text-small font-semibold text-brand-strong">
                            OK a les {formatTime(check.at)}
                          </span>
                        ) : (
                          <span className="shrink-0 text-small text-warning">Per comprovar</span>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
              <section className="mt-6">
                <h2 className="mb-2 text-section">Històric de comprovacions</h2>
                {mine.length === 0 ? (
                  <p className="text-small text-ink-soft">Encara no heu comprovat cap canvi.</p>
                ) : (
                  <ul className="divide-y divide-line rounded-panel border border-line bg-surface">
                    {mine.map((check, index) => (
                      <li key={index} className="flex items-center gap-3 px-4 py-2 text-small">
                        <span className="w-28 shrink-0 text-ink-soft">{formatDayTime(check.at)}</span>
                        <span className={cn('w-24 shrink-0 font-semibold', check.ok ? 'text-brand-strong' : 'text-warning')}>
                          {check.ok ? 'OK' : 'OK retirat'}
                        </span>
                        <span className="min-w-0 flex-1 truncate">{check.title}</span>
                        <span className="shrink-0 text-ink-soft">{check.by}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )
        }}
      </QueryView>
    </Screen>
  )
}
