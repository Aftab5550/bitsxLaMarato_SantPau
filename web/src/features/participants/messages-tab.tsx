import { useState } from 'react'
import type { ParticipantMessage } from '@/api/contract'
import { useParticipantMessages, useReplyMessage, useReviewMessage } from '@/api/messages'
import { useCan } from '@/app/session'
import { ActionError, EmptyState, QueryView } from '@/components/data-states'
import { Field } from '@/components/field'
import { StatusTag, type Tone } from '@/components/status-tag'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/input'
import { ca } from '@/i18n/ca'
import { formatDayMonth, formatTime } from '@/lib/dates'
import { formatList, lowerFirst, upperFirst } from '@/lib/text'

const text = ca.messages
const TEXT_MAX = 1000

type DiaryEntry = Extract<ParticipantMessage, { kind: 'diary' }>['entry']
type Question = Extract<ParticipantMessage, { kind: 'question' }>['question']

const SEVERITY_TONE: Record<DiaryEntry['severity'], Tone> = { mild: 'info', moderate: 'preventive', severe: 'critical' }
const when = (at: string) => `${formatDayMonth(at)}, ${formatTime(at)}`

/** El que el participant escriu des del mòbil. El seu text es pinta com a text, mai com a HTML. */
export function MessagesTab({ participantId }: { participantId: string }) {
  const messages = useParticipantMessages(participantId)
  return (
    <QueryView
      query={messages}
      isEmpty={(list) => list.length === 0}
      empty={<EmptyState title={text.empty(participantId)} detail={text.emptyDetail} />}
    >
      {(list) => (
        <ul aria-label={ca.participant.tabs.messages} className="-mt-4 divide-y divide-line border-b border-line">
          {list.map((message) =>
            message.kind === 'diary' ? (
              <DiaryItem key={message.entry.id} participantId={participantId} entry={message.entry} />
            ) : (
              <QuestionItem key={message.question.id} participantId={participantId} question={message.question} />
            ),
          )}
        </ul>
      )}
    </QueryView>
  )
}

function DiaryItem({ participantId, entry }: { participantId: string; entry: DiaryEntry }) {
  const canAnswer = useCan()('messages:answer')
  const review = useReviewMessage(participantId)
  return (
    <li className="flex items-start gap-6 py-4">
      <div className="min-w-0 flex-1">
        <p className="text-small text-ink-soft">{`${text.diary}, ${when(entry.at)}`}</p>
        <p className="mt-1 flex flex-wrap items-center gap-2">
          <span className="text-item">
            {upperFirst(formatList(entry.topics.map((topic) => lowerFirst(text.topic[topic]))))}
          </span>
          <StatusTag tone={SEVERITY_TONE[entry.severity]}>{text.severity[entry.severity]}</StatusTag>
        </p>
        {entry.text && <p className="mt-1 max-w-prose break-words whitespace-pre-line">{entry.text}</p>}
        {entry.reviewed && (
          <p className="mt-2 text-small text-ink-soft">{text.reviewed(entry.reviewed.by, when(entry.reviewed.at))}</p>
        )}
        <ActionError error={review.error} />
      </div>
      {!entry.reviewed &&
        (canAnswer ? (
          <Button variant="secondary" disabled={review.isPending} onClick={() => review.mutate(entry.id)}>
            {text.review}
          </Button>
        ) : (
          <StatusTag tone="pending">{text.pending}</StatusTag>
        ))}
    </li>
  )
}

function QuestionItem({ participantId, question }: { participantId: string; question: Question }) {
  const canAnswer = useCan()('messages:answer')
  const [writing, setWriting] = useState(false)
  const { answer } = question
  return (
    <li className="py-4">
      <div className="flex items-start gap-6">
        <div className="min-w-0 flex-1">
          <p className="text-small text-ink-soft">{`${text.question}, ${when(question.at)}`}</p>
          <p className="mt-1 max-w-prose text-item break-words whitespace-pre-line">{question.text}</p>
          {answer && (
            <div className="mt-2 max-w-prose rounded-block bg-page px-4 py-3">
              <p className="break-words whitespace-pre-line">{answer.text}</p>
              <p className="mt-1 text-small text-ink-soft">{text.answeredBy(answer.by, when(answer.at))}</p>
            </div>
          )}
        </div>
        {!answer && !canAnswer && <StatusTag tone="pending">{text.pending}</StatusTag>}
        {!answer && canAnswer && !writing && (
          <Button variant="secondary" onClick={() => setWriting(true)}>
            {text.reply}
          </Button>
        )}
      </div>
      {!answer && writing && (
        <ReplyForm participantId={participantId} messageId={question.id} onCancel={() => setWriting(false)} />
      )}
    </li>
  )
}

interface ReplyFormProps {
  participantId: string
  messageId: string
  onCancel: () => void
}

function ReplyForm({ participantId, messageId, onCancel }: ReplyFormProps) {
  const reply = useReplyMessage(participantId)
  const [written, setWritten] = useState('')
  const [attempted, setAttempted] = useState(false)
  const missing = written.trim() === ''
  return (
    <form
      noValidate
      className="mt-3 max-w-prose"
      onSubmit={(event) => {
        event.preventDefault()
        setAttempted(true)
        if (!missing) reply.mutate({ message_id: messageId, text: written })
      }}
    >
      <Field label={text.answer} hint={text.answerHint} error={attempted && missing ? text.answerMissing : null}>
        {(field) => (
          <Textarea
            {...field}
            autoFocus
            required
            maxLength={TEXT_MAX}
            value={written}
            onChange={(event) => setWritten(event.target.value)}
          />
        )}
      </Field>
      <ActionError error={reply.error} />
      <div className="mt-3 flex gap-2">
        <Button type="submit" disabled={reply.isPending}>
          {text.send}
        </Button>
        <Button variant="quiet" disabled={reply.isPending} onClick={onCancel}>
          {text.cancel}
        </Button>
      </div>
    </form>
  )
}
