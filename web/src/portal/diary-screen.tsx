import { useRef, useState } from 'react'
import { Navigate } from 'react-router'
import type { DiaryEntry, DiaryTopic, Severity } from '@/api/portal-contract'
import { Textarea } from '@/components/ui/input'
import { formatDayLong } from '@/lib/dates'
import { formatList, lowerFirst, upperFirst } from '@/lib/text'
import { useAddDiaryEntry, useDiary, usePortalSession } from './api'
import { Choice, Choices } from './choices'
import { BigButton, CallButton, PortalQuery, PortalScreen, ReviewState, SendError, Sent, UrgentNote } from './components'
import { Dictate } from './dictate'
import { text } from './text'

const TOPICS = Object.keys(text.diary.topic) as DiaryTopic[]
const LEVELS: Severity[] = ['mild', 'moderate', 'severe']
const TEXT_MAX = 1000

/** Només és del participant: un familiar que obri l'adreça torna a Inici. */
export function DiaryScreen() {
  const isParticipant = usePortalSession().kind === 'participant'
  const diary = useDiary({ enabled: isParticipant })
  const [sent, setSent] = useState<DiaryEntry | null>(null)
  if (!isParticipant) return <Navigate to="/pacient" replace />
  return (
    <PortalScreen title={text.diary.title}>
      <UrgentNote />
      {sent ? (
        <div className="flex flex-col gap-4">
          <Sent urgent={sent.severity === 'severe'}>
            {sent.severity === 'severe' ? text.diary.sentSevere : text.diary.sent}
          </Sent>
          {sent.severity === 'severe' && <CallButton prominent />}
          <BigButton variant="secondary" onClick={() => setSent(null)}>
            {text.diary.another}
          </BigButton>
        </div>
      ) : (
        <EntryForm onSent={setSent} />
      )}
      <section aria-labelledby="anotacions" className="mt-10">
        <h2 id="anotacions" className="text-portal-lead font-semibold">{text.diary.list}</h2>
        <PortalQuery query={diary}>
          {(entries) =>
            entries.length === 0 ? (
              <p className="mt-2 text-ink-soft">{text.diary.empty}</p>
            ) : (
              <ul aria-labelledby="anotacions" className="mt-2 divide-y divide-line border-y border-line">
                {entries.map((entry) => (
                  <Entry key={entry.id} entry={entry} />
                ))}
              </ul>
            )
          }
        </PortalQuery>
      </section>
    </PortalScreen>
  )
}

function EntryForm({ onSent }: { onSent: (entry: DiaryEntry) => void }) {
  const add = useAddDiaryEntry()
  const sending = useRef(false)
  const [topics, setTopics] = useState<DiaryTopic[]>([])
  const [severity, setSeverity] = useState<Severity>()
  const [written, setWritten] = useState('')
  const [salut, setSalut] = useState(false)
  const [missing, setMissing] = useState<string | null>(null)
  const needsText = topics.includes('other')

  const submit = () => {
    const incomplete = topics.length === 0 || !severity
    const problem = incomplete ? text.diary.missing : needsText && !written.trim() ? text.diary.missingText : null
    setMissing(problem)
    // Un segon toc arriba abans que el botó es desactivi.
    if (problem || !severity || sending.current) return
    sending.current = true
    add.mutate(
      { topics, severity, text: written, meva_salut: salut },
      { onSuccess: onSent, onSettled: () => (sending.current = false) },
    )
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
      className="flex flex-col gap-6"
    >
      <p>{text.diary.intro}</p>
      <fieldset className="min-w-0">
        <legend className="mb-3 text-portal-lead font-semibold">{text.diary.topics}</legend>
        <div className="flex flex-col gap-3 sm:grid sm:grid-cols-2">
          {TOPICS.map((topic) => (
            <Choice
              key={topic}
              type="checkbox"
              label={text.diary.topic[topic]}
              checked={topics.includes(topic)}
              onChange={() =>
                setTopics(topics.includes(topic) ? topics.filter((item) => item !== topic) : [...topics, topic])
              }
            />
          ))}
        </div>
      </fieldset>
      <div>
        <p aria-hidden className="mb-3 text-portal-lead font-semibold">{text.diary.severity}</p>
        <Choices
          name="severity"
          label={text.diary.severity}
          options={LEVELS}
          labels={text.diary.level}
          value={severity}
          onChange={setSeverity}
        />
      </div>
      <label className="block">
        <span className="font-semibold">{text.diary.text}</span>{' '}
        {!needsText && <span className="text-ink-soft">{text.diary.optional}</span>}
        <Textarea
          className="mt-2 min-h-24 px-4 py-3 text-portal"
          maxLength={TEXT_MAX}
          value={written}
          onChange={(event) => setWritten(event.target.value)}
        />
      </label>
      <Dictate value={written} max={TEXT_MAX} onChange={setWritten} />
      <div>
        <Choice type="checkbox" label={text.diary.salut} checked={salut} onChange={() => setSalut(!salut)} />
        <p className="mt-2 text-ink-soft">{text.diary.salutExample}</p>
      </div>
      {missing && (
        <p role="alert" className="rounded-control bg-critical-bg px-4 py-3 text-critical">
          {missing}
        </p>
      )}
      <SendError error={add.error} />
      <BigButton type="submit" disabled={add.isPending}>
        {add.isPending ? text.confirm.sending : text.diary.send}
      </BigButton>
    </form>
  )
}

function Entry({ entry }: { entry: DiaryEntry }) {
  const topics = entry.topics.map((topic, index) =>
    index === 0 ? text.diary.topic[topic] : lowerFirst(text.diary.topic[topic]),
  )
  return (
    <li className="py-4">
      <p className="text-ink-soft">{upperFirst(formatDayLong(entry.at))}</p>
      <h3 className="font-semibold">{formatList(topics)}</h3>
      <p>{text.diary.level[entry.severity]}</p>
      {entry.text && <p className="mt-1 break-words whitespace-pre-line">{entry.text}</p>}
      {entry.meva_salut && <p className="mt-1 text-ink-soft">{text.diary.salutSent}</p>}
      <ReviewState done={entry.reviewed !== null}>{text.diary.reviewed(entry)}</ReviewState>
    </li>
  )
}
