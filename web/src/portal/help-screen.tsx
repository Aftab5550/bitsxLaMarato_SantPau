import { ChevronDown } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { FaqEntry, Question } from '@/api/portal-contract'
import { Input, Textarea } from '@/components/ui/input'
import { formatDayLong } from '@/lib/dates'
import { upperFirst } from '@/lib/text'
import { useAsk, useDocuments, useFaq, usePortalSession, useQuestions } from './api'
import { BigButton, CallButton, PortalQuery, PortalScreen, SendError, Sent, UrgentNote } from './components'
import { searchFaq } from './faq'
import { text } from './text'

const TEXT_MAX = 1000

export function HelpScreen() {
  const isParticipant = usePortalSession().kind === 'participant'
  const faq = useFaq()
  const documents = useDocuments()
  return (
    <PortalScreen title={text.help.title}>
      <UrgentNote />
      <PortalQuery query={faq}>
        {(entries) => (
          <>
            <Search entries={entries} />
            {isParticipant && <MyQuestions />}
            <Section id="preguntes" title={text.help.faq}>
              {entries.map((entry) => (
                <Disclosure key={entry.id} title={entry.question}>
                  <Answer entry={entry} />
                </Disclosure>
              ))}
            </Section>
          </>
        )}
      </PortalQuery>
      <PortalQuery query={documents}>
        {(items) => (
          <Section id="material" title={text.help.documents}>
            {items.map((item) => (
              <Disclosure key={item.id} title={item.title}>
                {item.body.map((paragraph) => (
                  <p key={paragraph} className="mb-3">{paragraph}</p>
                ))}
                <p className="text-ink-soft">
                  {text.help.version(item.version)} {text.help.authorized(item.authorized)}
                </p>
              </Disclosure>
            ))}
          </Section>
        )}
      </PortalQuery>
    </PortalScreen>
  )
}

/** Cada cerca és nova, encara que es repeteixi el text: així es torna a oferir l'enviament. */
function Search({ entries }: { entries: FaqEntry[] }) {
  const [written, setWritten] = useState('')
  const [search, setSearch] = useState<{ query: string; id: number } | null>(null)
  return (
    <>
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault()
          const query = written.trim()
          setSearch(query ? { query, id: (search?.id ?? 0) + 1 } : null)
        }}
      >
        <label className="block">
          <span className="text-portal-lead font-semibold">{text.help.search}</span>
          <Input
            type="search"
            className="mt-2 h-auto min-h-14 px-4 text-portal"
            maxLength={TEXT_MAX}
            value={written}
            onChange={(event) => setWritten(event.target.value)}
          />
        </label>
        <BigButton type="submit" className="mt-3">
          {text.help.submit}
        </BigButton>
      </form>
      {search && <Result key={search.id} entries={entries} query={search.query} />}
    </>
  )
}

/** Una pregunta clínica o sense resposta no n'ensenya mai cap: ofereix l'equip. */
function Result({ entries, query }: { entries: FaqEntry[]; query: string }) {
  const isParticipant = usePortalSession().kind === 'participant'
  const result = searchFaq(entries, query)
  const region = useRef<HTMLElement>(null)
  useEffect(() => {
    region.current?.focus()
  }, [])
  return (
    <section
      ref={region}
      tabIndex={-1}
      aria-label={text.help.result}
      className="mt-6 flex flex-col gap-4 rounded-panel border-2 border-brand-action px-5 py-4 outline-none"
    >
      {result.kind === 'answers' ? (
        result.entries.map((entry) => (
          <div key={entry.id}>
            <h2 className="mb-1 text-portal-lead font-semibold text-balance">{entry.question}</h2>
            <Answer entry={entry} />
          </div>
        ))
      ) : (
        <p className="text-portal-lead font-semibold text-balance">
          {result.kind === 'clinical' ? text.help.clinical : text.help.none}
        </p>
      )}
      {isParticipant ? (
        <AskTeam query={query} note={result.kind === 'answers' ? text.help.notFound : null} />
      ) : (
        result.kind !== 'answers' && <p>{text.help.clinicalRelative}</p>
      )}
      {result.kind !== 'answers' && <CallButton />}
    </section>
  )
}

function Answer({ entry }: { entry: FaqEntry }) {
  return (
    <>
      <p>{entry.answer}</p>
      <p className="mt-2 text-ink-soft">{text.help.authorized(entry.authorized)}</p>
    </>
  )
}

function AskTeam({ query, note }: { query: string; note: string | null }) {
  const ask = useAsk()
  const sending = useRef(false)
  const [written, setWritten] = useState(query)
  const [missing, setMissing] = useState(false)

  if (ask.isSuccess) return <Sent>{text.help.sent}</Sent>
  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        setMissing(!written.trim())
        // Un segon toc arriba abans que el botó es desactivi.
        if (!written.trim() || sending.current) return
        sending.current = true
        ask.mutate({ text: written }, { onSettled: () => (sending.current = false) })
      }}
    >
      {note && <p>{note}</p>}
      <label className="block">
        <span className="font-semibold">{text.help.question}</span>
        <Textarea
          className="mt-2 min-h-14 px-4 py-3 text-portal"
          maxLength={TEXT_MAX}
          value={written}
          onChange={(event) => setWritten(event.target.value)}
        />
      </label>
      {missing && (
        <p role="alert" className="rounded-control bg-critical-bg px-4 py-3 text-critical">
          {text.help.missing}
        </p>
      )}
      <SendError error={ask.error} />
      <BigButton type="submit" variant={note ? 'secondary' : 'primary'} disabled={ask.isPending}>
        {ask.isPending ? text.confirm.sending : text.help.send}
      </BigButton>
    </form>
  )
}

function MyQuestions() {
  const questions = useQuestions()
  return (
    <PortalQuery query={questions}>
      {(items) =>
        items.length === 0 ? null : (
          <section aria-labelledby="consultes" className="mt-10">
            <h2 id="consultes" className="text-portal-lead font-semibold">{text.help.mine}</h2>
            <ul aria-labelledby="consultes" className="mt-2 divide-y divide-line border-y border-line">
              {items.map((item) => (
                <MyQuestion key={item.id} question={item} />
              ))}
            </ul>
          </section>
        )
      }
    </PortalQuery>
  )
}

function MyQuestion({ question: { at, text: asked, answer } }: { question: Question }) {
  return (
    <li className="py-4">
      <p className="text-ink-soft">{upperFirst(formatDayLong(at))}</p>
      <p className="font-semibold break-words whitespace-pre-line">{asked}</p>
      {answer ? (
        <div className="mt-2 rounded-control bg-brand-soft px-4 py-3">
          <p className="break-words whitespace-pre-line">{answer.text}</p>
          <p className="mt-1 text-ink-soft">{text.help.answeredBy(answer.by, answer.at)}</p>
        </div>
      ) : (
        <p className="mt-1 text-ink-soft">{text.help.waiting}</p>
      )}
    </li>
  )
}

const Section = ({ id, title, children }: { id: string; title: string; children: ReactNode }) => (
  <section aria-labelledby={id} className="mt-10">
    <h2 id={id} className="text-portal-lead font-semibold">{title}</h2>
    <div className="mt-2 divide-y divide-line border-y border-line">{children}</div>
  </section>
)

const Disclosure = ({ title, children }: { title: string; children: ReactNode }) => (
  <details className="group">
    <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-3 font-semibold [&::-webkit-details-marker]:hidden">
      {title}
      <ChevronDown className="size-6 shrink-0 text-brand-action group-open:rotate-180" aria-hidden />
    </summary>
    <div className="pb-4">{children}</div>
  </details>
)
