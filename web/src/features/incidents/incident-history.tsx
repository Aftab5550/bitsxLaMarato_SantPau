import { useState } from 'react'
import { Link } from 'react-router'
import type { IncidentSummary } from '@/api/contract'
import { StatusTag, type Tone } from '@/components/status-tag'
import { Input, Select } from '@/components/ui/input'
import { formatDayMonth, formatTime } from '@/lib/dates'
import { patientLabel, withPatientNames } from '@/lib/patients'

interface HistoryEntry {
  id: string
  at: string
  title: string
  place: string
  people: string
  reportedBy: string
  state: 'open' | 'resolved' | 'rejected'
  link?: string
}

const PLACE: Record<IncidentSummary['type'], string> = {
  resource_block: 'Edifici B · Sala RM',
  group_block: 'Edifici A · Secció',
  participant_request: 'App del pacient / telèfon',
  participant_availability: 'App del pacient / telèfon',
  result_delay: 'Laboratori · Edifici B',
  availability_missing: 'Neuropsicologia · Edifici A',
}
const REPORTER: Record<IncidentSummary['type'], string> = {
  resource_block: 'Servei tècnic de radiologia',
  group_block: 'Responsable de secció',
  participant_request: 'El pacient',
  participant_availability: 'El pacient',
  result_delay: 'Laboratori',
  availability_missing: 'Motor de planificació',
}

/** Imprevistos ja tancats (dades d'exemple). */
const PAST: HistoryEntry[] = [
  { id: 'H-07', at: '2027-01-28T16:20', title: 'PET 1 sense radiofàrmac de 8.00 a 10.00', place: 'Edifici B · Sala PET', people: 'Cap pacient afectat', reportedBy: 'Medicina nuclear', state: 'resolved' },
  { id: 'H-06', at: '2027-01-29T09:55', title: 'P013 arriba tard a la visita neurològica', place: 'Edifici A · Consulta 1', people: 'P013 · Dolors Riera, Dra. Laia Martí', reportedBy: 'Infermeria 1', state: 'resolved' },
  { id: 'H-05', at: '2027-01-11T09:40', title: 'Informe d’analítica de P016 arriba amb retard', place: 'Laboratori · Edifici B', people: 'P016 · Lluís Torrent', reportedBy: 'Laboratori', state: 'resolved' },
  { id: 'H-04', at: '2027-01-05T07:50', title: 'Box d’infermeria 2 tancat per neteja', place: 'Edifici A · Box infermeria 2', people: 'P012 · Ramon Oliva', reportedBy: 'Serveis generals', state: 'resolved' },
  { id: 'H-03', at: '2027-01-22T10:30', title: 'P015 demana canviar la visita de la setmana 20', place: 'App del pacient / telèfon', people: 'P015 · Pilar Navarro', reportedBy: 'El pacient', state: 'rejected' },
]

const STATE: Record<HistoryEntry['state'], { tone: Tone; label: string }> = {
  open: { tone: 'pending', label: 'Obert' },
  resolved: { tone: 'confirmed', label: 'Resolt' },
  rejected: { tone: 'neutral', label: 'Rebutjat' },
}

/** Històric d'imprevistos i incidències: data, hora, lloc i persones implicades. */
export function IncidentHistory({ open }: { open: IncidentSummary[] }) {
  const [query, setQuery] = useState('')
  const [state, setState] = useState('all')
  const entries: HistoryEntry[] = [
    ...open.map((incident) => ({
      id: incident.id,
      at: incident.created_at,
      title: withPatientNames(incident.title),
      place: PLACE[incident.type],
      people: incident.affected_participants.length > 0 ? incident.affected_participants.map(patientLabel).join(', ') : 'Equip de neuropsicologia',
      reportedBy: REPORTER[incident.type],
      state: 'open' as const,
      link: `/imprevistos/${incident.id}`,
    })),
    ...PAST.map((entry) => ({ ...entry, title: withPatientNames(entry.title) })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .filter((entry) => state === 'all' || entry.state === state)
    .filter((entry) => `${entry.title} ${entry.place} ${entry.people} ${entry.reportedBy}`.toLowerCase().includes(query.toLowerCase()))

  return (
    <section className="mt-8">
      <div className="mb-2 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-section">Històric d’imprevistos i incidències</h2>
          <p className="text-small text-ink-soft">Queda tot registrat amb data, hora, lloc i persones implicades. No es pot esborrar.</p>
        </div>
        <div className="flex gap-2">
          <Input aria-label="Cercar a l’històric" placeholder="Cercar pacient, lloc o persona" value={query} onChange={(event) => setQuery(event.target.value)} className="w-64" />
          <Select aria-label="Estat" value={state} onChange={(event) => setState(event.target.value)} className="w-40">
            <option value="all">Tots els estats</option>
            <option value="open">Oberts</option>
            <option value="resolved">Resolts</option>
            <option value="rejected">Rebutjats</option>
          </Select>
        </div>
      </div>
      <table className="w-full table-fixed text-left">
        <thead>
          <tr className="border-b border-line text-small text-ink-soft">
            <th className="w-[9%] py-2 font-semibold">Data</th>
            <th className="w-[6%] py-2 font-semibold">Hora</th>
            <th className="w-[29%] py-2 font-semibold">Imprevist</th>
            <th className="w-[18%] py-2 font-semibold">Lloc</th>
            <th className="w-[18%] py-2 font-semibold">Persones implicades</th>
            <th className="w-[12%] py-2 font-semibold">Avisat per</th>
            <th className="w-[8%] py-2 font-semibold">Estat</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.id} className="border-b border-line align-top">
              <td className="py-2 text-small">{formatDayMonth(entry.at)}</td>
              <td className="py-2 text-small">{formatTime(entry.at)}</td>
              <td className="py-2 text-item">
                {entry.link ? (
                  <Link to={entry.link} className="hover:text-brand-action hover:underline">
                    {entry.title}
                  </Link>
                ) : (
                  entry.title
                )}
              </td>
              <td className="py-2 text-small">{entry.place}</td>
              <td className="py-2 text-small">{entry.people}</td>
              <td className="py-2 text-small">{entry.reportedBy}</td>
              <td className="py-2">
                <StatusTag tone={STATE[entry.state].tone}>{STATE[entry.state].label}</StatusTag>
              </td>
            </tr>
          ))}
          {entries.length === 0 && (
            <tr>
              <td colSpan={7} className="py-4 text-small text-ink-soft">
                Cap imprevist amb aquests filtres.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  )
}
