import { useId, useState } from 'react'
import { Navigate } from 'react-router'
import type { Medication, Trial } from '@/api/portal-contract'
import { Select } from '@/components/ui/input'
import { normalize, upperFirst } from '@/lib/text'
import { useMedication, usePortalSession, useTrials } from './api'
import { BigButton, Disclosure, PortalQuery, Section } from './components'
import { Dictate } from './dictate'
import { TextField } from './form'
import { ActiveMedication, MedicationList } from './material-screen'
import { HubScreen } from './hub'
import { dateWithYear, text } from './text'

/** Només és del participant: un familiar que obri l'adreça torna a Inici. */
export function StudyScreen() {
  const isParticipant = usePortalSession().kind === 'participant'
  if (!isParticipant) return <Navigate to="/pacient" replace />
  return (
    <HubScreen title={text.study.hubTitle} crumb={text.study.crumb}>
      <Study />
    </HubScreen>
  )
}

function Study() {
  const trials = useTrials()
  const medication = useMedication()
  return (
    <PortalQuery query={trials}>
      {([current, ...previous]) =>
        current && (
          <>
            <ActiveMedication />
            <section aria-labelledby="assajos" className="mt-10">
              <h2 id="assajos" className="text-portal-lead font-semibold">{text.study.mine}</h2>
              <ul aria-labelledby="assajos" className="mt-2 divide-y divide-line border-y border-line">
                {[current, ...previous].map((trial) => (
                  <li key={trial.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
                    <span className="flex-1">
                      <span className="block font-semibold">{trial.name}</span>
                      <span className="block text-ink-soft">{text.study.from(trial.from, trial.to)}</span>
                    </span>
                    <span
                      className={
                        trial === current
                          ? 'rounded-full bg-brand-action px-3 py-0.5 font-semibold text-white'
                          : 'rounded-full bg-page px-3 py-0.5 font-semibold text-ink-soft'
                      }
                    >
                      {trial === current ? text.study.now : text.study.finished}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
            <section aria-labelledby="estudi" className="mt-10">
              <div className="rounded-panel bg-brand-soft px-5 py-4">
                <p className="font-semibold text-brand-strong">{text.study.now}</p>
                <h2 id="estudi" className="text-portal-date font-semibold">{current.name}</h2>
                <p className="mt-1">{current.about}</p>
                <p className="mt-2 text-ink-soft">{text.study.from(current.from, current.to)}</p>
              </div>
              <div className="mt-4 divide-y divide-line border-y border-line">
                <TrialDetail trial={current} />
              </div>
            </section>
            <Search trials={[current, ...previous]} medication={medication.data ?? []} />
            <Section id="anteriors" title={text.study.previous}>
              {previous.map((trial) => (
                <Disclosure key={trial.id} title={trial.name}>
                  <p>{trial.about}</p>
                  <p className="mt-1 mb-3 text-ink-soft">{text.study.from(trial.from, trial.to)}</p>
                  <p><strong className="font-semibold">{text.study.treatment}:</strong> {trial.treatment}</p>
                  <p><strong className="font-semibold">{text.study.places}:</strong> {trial.places.join('. ')}</p>
                </Disclosure>
              ))}
            </Section>
            <p className="mt-4 text-ink-soft">{text.study.example}</p>
          </>
        )
      }
    </PortalQuery>
  )
}

const TrialDetail = ({ trial }: { trial: Trial }) => (
  <>
    <Disclosure title={text.study.treatment}>
      <p>{trial.treatment}</p>
    </Disclosure>
    <Disclosure title={text.study.team}>
      <ul className="flex flex-col gap-3">
        {trial.team.map((person) => (
          <li key={person.name}>
            <p className="font-semibold">{person.name}</p>
            <p>{person.role}</p>
          </li>
        ))}
      </ul>
    </Disclosure>
    <Disclosure title={text.study.places}>
      <ul className="list-disc pl-6">
        {trial.places.map((place) => <li key={place}>{place}</li>)}
      </ul>
    </Disclosure>
    <Disclosure title={text.study.tests}>
      <ul className="list-disc pl-6">
        {trial.tests.map((test) => <li key={test.name}>{test.name}</li>)}
      </ul>
    </Disclosure>
  </>
)

interface Filters { trial: string; medication: string; place: string; test: string }
const NO_FILTERS: Filters = { trial: '', medication: '', place: '', test: '' }

function Search({ trials, medication }: { trials: readonly Trial[]; medication: readonly Medication[] }) {
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState(NO_FILTERS)
  const filtered = Object.values(filters).some(Boolean)
  const words = normalize(query).split(/\s+/).filter(Boolean)
  const has = (...parts: string[]) => words.every((word) => normalize(parts.join(' ')).includes(word))

  const tests = trials.flatMap((trial) =>
    trial.tests
      .filter((test) =>
        (!filters.trial || trial.id === filters.trial) && (!filters.medication || trial.treatment === filters.medication) &&
        (!filters.place || test.place === filters.place) && (!filters.test || test.name === filters.test) &&
        has(test.name, test.place, trial.name))
      .map((test) => ({ ...test, trial: trial.name })),
  )
  const medicines = filtered || words.length === 0 ? [] : medication.filter((item) => has(item.name, item.by))
  const treatments = filtered || words.length === 0 ? [] : trials.filter((trial) => has(trial.treatment))
  const count = tests.length + medicines.length + treatments.length
  const all = trials.flatMap((trial) => trial.tests)
  const set = (change: Partial<Filters>) => setFilters({ ...filters, ...change })
  return (
    <section role="search" aria-labelledby="buscar" className="mt-10 flex flex-col gap-4">
      <h2 id="buscar" className="text-portal-lead font-semibold">{text.study.search}</h2>
      <TextField label={text.study.query} help={text.study.queryExample} type="search" maxLength={100} value={query} onChange={setQuery} />
      <Dictate value={query} max={100} onChange={setQuery} />
      <div>
        {/* Els filtres, a la vista, com a l'original. */}
        <div>
          <div className="flex flex-col gap-4">
            <Filter label={text.study.trial} value={filters.trial} onChange={(trial) => set({ trial })}
              options={trials.map(({ id, name }) => ({ value: id, label: name }))} />
            <Filter label={text.study.medication} value={filters.medication} onChange={(value) => set({ medication: value })}
              options={unique(trials.map((trial) => trial.treatment))} />
            <Filter label={text.study.place} value={filters.place} onChange={(place) => set({ place })}
              options={unique(all.map((test) => test.place))} />
            <Filter label={text.study.test} value={filters.test} onChange={(test) => set({ test })}
              options={unique(all.map((test) => test.name))} />
          </div>
        </div>
      </div>
      {(filtered || words.length > 0) && (
        <>
          <p role="status" className="font-semibold">{count === 0 ? text.study.none : text.study.results(count)}</p>
          {medicines.length > 0 && <MedicationList items={medicines} />}
          {(tests.length > 0 || treatments.length > 0) && (
            <ul className="divide-y divide-line border-y border-line">
              {treatments.map((trial) => (
                <li key={trial.id} className="py-4">
                  <p className="font-semibold">{trial.name}. {text.study.treatment}</p>
                  <p>{trial.treatment}</p>
                </li>
              ))}
              {tests.map((test) => (
                <li key={`${test.trial}-${test.name}`} className="py-4">
                  <p className="font-semibold">{test.name}</p>
                  <p className="text-ink-soft">{test.trial}. {test.place}</p>
                  <ul className="mt-1 list-disc pl-6">
                    {unique(test.dates).map(({ value }) => <li key={value}>{upperFirst(dateWithYear(value))}</li>)}
                  </ul>
                </li>
              ))}
            </ul>
          )}
          <BigButton
            variant="secondary"
            onClick={() => {
              setQuery('')
              setFilters(NO_FILTERS)
            }}
          >
            {text.study.clear}
          </BigButton>
        </>
      )}
    </section>
  )
}

/** Les opcions d'un filtre, sense repetir. El tractament és llarg: n'hi ha prou amb la primera frase. */
const unique = (values: readonly string[]) =>
  [...new Set(values)].map((value) => ({ value, label: value.split('. ')[0]! }))

interface FilterProps {
  label: string
  options: readonly { value: string; label: string }[]
  value: string
  onChange: (value: string) => void
}

function Filter({ label, options, value, onChange }: FilterProps) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="font-semibold">{label}</label>
      <Select
        id={id}
        className="mt-2 h-auto min-h-14 px-4 text-portal"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{text.study.any}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </Select>
    </div>
  )
}
