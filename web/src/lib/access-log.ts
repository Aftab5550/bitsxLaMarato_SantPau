import { useEffect, useState } from 'react'
import { createStore } from './demo-store'

export interface AccessEntry {
  id: string
  name: string
  role: string
  email: string
  /** Moment d'entrada en hora simulada de l'aplicació. */
  at: string
  /** Minuts que ha estat dins; null si encara hi és. */
  minutes: number | null
  /** Només per als accessos d'aquesta sessió: l'hora real d'entrada, per comptar el temps. */
  startedMs?: number
}

/** Accessos anteriors d'exemple (persones fictícies) i, a sobre, els d'aquesta demo. */
export const accessLog = createStore<AccessEntry[]>([
  { id: 'S1', name: 'Marta Ferrer', role: 'Coordinació', email: 'marta.ferrer@santpau.demo', at: '2027-01-29T07:48', minutes: 312 },
  { id: 'S2', name: 'Dr. Jordi Casals', role: 'Responsable Metge', email: 'jordi.casals@santpau.demo', at: '2027-01-29T08:20', minutes: 205 },
  { id: 'S3', name: 'Dra. Núria Bosch', role: 'Direcció', email: 'nuria.bosch@santpau.demo', at: '2027-01-28T09:10', minutes: 48 },
  { id: 'S4', name: 'Marta Ferrer', role: 'Coordinació', email: 'marta.ferrer@santpau.demo', at: '2027-01-28T07:52', minutes: 295 },
])

let counter = 0

export function recordEntry(name: string, role: string, email: string, at: string) {
  closeOpenEntries()
  counter += 1
  accessLog.set((current) => [{ id: `N${counter}`, name, role, email, at, minutes: null, startedMs: Date.now() }, ...current])
}

/** En sortir de la sessió, l'accés queda tancat amb el temps que ha durat. */
export function closeOpenEntries() {
  accessLog.set((current) =>
    current.map((entry) =>
      entry.minutes === null ? { ...entry, minutes: Math.max(1, Math.round((Date.now() - (entry.startedMs ?? Date.now())) / 60000)) } : entry,
    ),
  )
}

/** Minuts d'un accés; si encara és obert, compta fins ara. */
export function minutesOf(entry: AccessEntry, nowMs: number): number {
  return entry.minutes ?? Math.max(1, Math.round((nowMs - (entry.startedMs ?? nowMs)) / 60000))
}

export const formatMinutes = (minutes: number) =>
  minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`

export function useNowMs(everyMs = 15000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), everyMs)
    return () => clearInterval(id)
  }, [everyMs])
  return now
}
