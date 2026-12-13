import { useEffect, useRef, useState } from 'react'
import { Navigate } from 'react-router'
import type { FaqEntry } from '@/api/portal-contract'
import { Input, Textarea } from '@/components/ui/input'
import { useAsk, useDocuments, useFaq, usePortalSession } from './api'
import {
  BigButton, CallButton, Disclosure, PortalQuery, Section, SendError, Sent, UrgentNote,
} from './components'
import { searchFaq } from './faq'
import { HubScreen } from './hub'
import { text } from './text'

const TEXT_MAX = 1000

/** L'ajuda del familiar. El participant la té al xat i a Material adjunt. */
export function HelpScreen() {
  if (usePortalSession().kind === 'participant') return <Navigate to="/pacient/xat?vista=preguntes" replace />
  return (
    <HubScreen title={text.help.title} crumb={text.help.crumb}>
      <UrgentNote />
      <Faq />
      <HospitalDocuments title={text.help.documents} />
    </HubScreen>
  )
}

/** Preguntes freqüents: buscador i respostes ja escrites i autoritzades. */
export function Faq() {
  const faq = useFaq()
  return (
    <PortalQuery query={faq}>
      {(entries) => (
        <>
          <p className="mb-5 w-fit max-w-[90%] rounded-panel rounded-tl-none bg-brand-soft px-5 py-4">{text.chat.hello}</p>
          <Search entries={entries} />
          {(['illness', 'visits'] as const).map((group) => (
            <Section key={group} id={`preguntes-${group}`} title={text.chat[group]}>
              {entries.filter((entry) => entry.group === group).map((entry) => (
                <Disclosure key={entry.id} title={entry.question}>
                  <Answer entry={entry} />
                </Disclosure>
              ))}
            </Section>
          ))}
        </>
      )}
    </PortalQuery>
  )
}

/** El que l'equip ha autoritzat a compartir. */
export function HospitalDocuments({ title }: { title: string }) {
  const documents = useDocuments()
  return (
    <PortalQuery query={documents}>
      {(items) => (
        <Section id="hospital" title={title}>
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
