import { accessLog, formatMinutes, minutesOf, useNowMs } from '@/lib/access-log'
import { formatDayTime } from '@/lib/dates'
import { useStore } from '@/lib/demo-store'

/** Qui ha entrat a l'aplicació, quan i quant de temps hi ha estat. */
export function AccessTable() {
  const entries = useStore(accessLog)
  const nowMs = useNowMs()
  return (
    <table aria-label="Accessos" className="w-full text-left text-small">
      <thead className="sticky top-0 bg-surface text-ink-soft">
        <tr className="border-b border-line">
          <th className="py-2 pr-3 font-normal">Persona</th>
          <th className="py-2 pr-3 font-normal">Correu</th>
          <th className="py-2 pr-3 font-normal">Entrada</th>
          <th className="py-2 pr-3 font-normal">Temps dins</th>
        </tr>
      </thead>
      <tbody>
        {entries.map((entry) => (
          <tr key={entry.id} className="border-b border-line last:border-b-0">
            <td className="py-2 pr-3"><span className="font-semibold">{entry.name}</span><span className="block text-ink-soft">{entry.role}</span></td>
            <td className="py-2 pr-3 text-ink-soft">{entry.email}</td>
            <td className="py-2 pr-3">{formatDayTime(entry.at)}</td>
            <td className="py-2 pr-3">
              {entry.minutes === null ? (
                <span className="font-semibold text-brand-action">En curs · {formatMinutes(minutesOf(entry, nowMs))}</span>
              ) : (
                formatMinutes(entry.minutes)
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
