import { useRef, useState } from 'react'
import { Navigate } from 'react-router'
import type { Question, QuestionTopic } from '@/api/portal-contract'
import { Select, Textarea } from '@/components/ui/input'
import { formatDayLong } from '@/lib/dates'
import { upperFirst } from '@/lib/text'
import { useAsk, usePortalSession, useQuestions } from './api'
import { BigButton, PortalQuery, ReviewState, SendError, Sent, UrgentNote } from './components'
import { DiarySection } from './diary-screen'
import { Dictate } from './dictate'
import { Problem } from './form'
import { Faq } from './help-screen'
import { HubScreen } from './hub'
import { text } from './text'

const TOPICS = Object.keys(text.chat.topics) as QuestionTopic[]
const TEXT_MAX = 1000

/**
 * Diari i xat: el diari, el xat amb l'equip i les preguntes freqüents, en una sola pantalla.
 * Només és del participant: un familiar té Ajuda.
 */
export function ChatScreen() {
  const isParticipant = usePortalSession().kind === 'participant'
  if (!isParticipant) return <Navigate to="/pacient/ajuda" replace />
  return (
    <HubScreen title={text.chat.both} crumb={text.chat.crumb}>
      <UrgentNote />
      <DiarySection />
      <section aria-labelledby="xat" className="mt-12">
        <h2 id="xat" className="mb-4 text-portal-date font-semibold">{text.chat.teamTitle}</h2>
        <Team />
      </section>
      <section aria-labelledby="preguntes" className="mt-12">
        <h2 id="preguntes" className="mb-4 text-portal-date font-semibold">{text.chat.faqTitle}</h2>
        <Faq />
      </section>
    </HubScreen>
  )
}

function Team() {
  const questions = useQuestions()
  const [sent, setSent] = useState(false)
  return (
    <>
      {sent ? (
        <div className="flex flex-col gap-4">
          <Sent>{text.chat.sent}</Sent>
          <BigButton variant="secondary" onClick={() => setSent(false)}>{text.chat.another}</BigButton>
        </div>
      ) : (
        <Compose onSent={() => setSent(true)} />
      )}
      <section aria-labelledby="missatges" className="mt-10">
        <h2 id="missatges" className="text-portal-lead font-semibold">{text.chat.mine}</h2>
        <PortalQuery query={questions}>
          {(items) =>
            items.length === 0 ? (
              <p className="mt-2 text-ink-soft">{text.chat.empty}</p>
            ) : (
              <ul aria-labelledby="missatges" className="mt-4 flex flex-col gap-8">
                {items.map((item) => (
                  <Conversation key={item.id} question={item} />
                ))}
              </ul>
            )
          }
        </PortalQuery>
      </section>
    </>
  )
}

function Compose({ onSent }: { onSent: () => void }) {
  const ask = useAsk()
  const sending = useRef(false)
  const [topic, setTopic] = useState<QuestionTopic>('visit')
  const [written, setWritten] = useState('')
  const [missing, setMissing] = useState(false)
  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault()
        const complete = topic !== undefined && written.trim() !== ''
        setMissing(!complete)
        // Un segon toc arriba abans que el botó es desactivi.
        if (!complete || sending.current) return
        sending.current = true
        ask.mutate({ text: written, topic }, { onSuccess: onSent, onSettled: () => (sending.current = false) })
      }}
    >
      <p>{text.chat.intro}</p>
      <label className="block">
        <span className="text-portal-lead font-semibold">{text.chat.topic}</span>
        <Select
          className="mt-2 h-auto min-h-14 w-full px-4 text-portal font-semibold"
          value={topic}
          onChange={(event) => setTopic(event.target.value as QuestionTopic)}
        >
          {TOPICS.map((option) => (
            <option key={option} value={option}>{text.chat.topics[option]}</option>
          ))}
        </Select>
      </label>
      <label className="block">
        <span className="text-portal-lead font-semibold">{text.chat.message}</span>
        <Textarea
          className="mt-2 min-h-24 px-4 py-3 text-portal"
          maxLength={TEXT_MAX}
          value={written}
          onChange={(event) => setWritten(event.target.value)}
        />
      </label>
      <Dictate value={written} max={TEXT_MAX} onChange={setWritten} />
      {missing && <Problem>{text.chat.missing}</Problem>}
      <SendError error={ask.error} />
      <BigButton type="submit" disabled={ask.isPending}>
        {ask.isPending ? text.confirm.sending : text.chat.send}
      </BigButton>
    </form>
  )
}

/** El seu missatge a la dreta i la resposta a l'esquerra, amb qui parla escrit a sobre. */
function Conversation({ question: { at, topic, text: asked, answer } }: { question: Question }) {
  return (
    <li>
      <p className="text-center text-ink-soft">{upperFirst(formatDayLong(at))}</p>
      <div className="mt-2 ml-auto w-fit max-w-[90%] rounded-panel rounded-tr-none bg-brand-soft px-5 py-3">
        <p className="font-semibold text-brand-strong">{text.chat.you}</p>
        <p className="text-ink-soft">{text.chat.topics[topic]}</p>
        <p className="break-words whitespace-pre-line">{asked}</p>
      </div>
      {answer && (
        <div className="mt-3 w-fit max-w-[90%] rounded-panel rounded-tl-none border border-line-strong px-5 py-3">
          <p className="font-semibold text-brand-strong">{text.help.answeredBy(answer.by, answer.at)}</p>
          <p className="break-words whitespace-pre-line">{answer.text}</p>
        </div>
      )}
      <ReviewState done={answer !== null}>{answer ? text.chat.answered : text.chat.waiting}</ReviewState>
    </li>
  )
}
