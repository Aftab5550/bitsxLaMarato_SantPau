import { useState, type ReactNode } from 'react'
import type { Device, DiaryEntry, PatientDocument, Question, Review } from '@/api/portal-contract'
import { useParticipantMessages, useReplyMessage, useReviewMessage } from '@/api/messages'
import { useCan } from '@/app/session'
import { ActionError, EmptyState, QueryView } from '@/components/data-states'
import { Field } from '@/components/field'
import { StatusTag, type Tone } from '@/components/status-tag'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/input'
import { ca } from '@/i18n/ca'
import { formatDayFull, formatDayMonth, formatTime } from '@/lib/dates'
import { formatList, lowerFirst, upperFirst } from '@/lib/text'

const text = ca.messages
const TEXT_MAX = 1000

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
          {list.map((message) => {
            switch (message.kind) {
              case 'diary':
                return <DiaryItem key={message.entry.id} participantId={participantId} entry={message.entry} />
              case 'question':
                return <QuestionItem key={message.question.id} participantId={participantId} question={message.question} />
              case 'document':
                return <DocumentItem key={message.document.id} participantId={participantId} document={message.document} />
              case 'device':
                return <DeviceItem key={message.device.id} participantId={participantId} device={message.device} />
            }
          })}
        </ul>
      )}
    </QueryView>
  )
}

function DiaryItem({ participantId, entry }: { participantId: string; entry: DiaryEntry }) {
  return (
    <ReviewItem participantId={participantId} id={entry.id} reviewed={entry.reviewed} action={text.review} done={text.reviewed}>
      <p className="text-small text-ink-soft">{`${text.diary}, ${when(entry.at)}`}</p>
      <p className="mt-1 flex flex-wrap items-center gap-2">
        <span className="text-item">
          {upperFirst(formatList(entry.topics.map((topic) => lowerFirst(text.topic[topic]))))}
        </span>
        <StatusTag tone={SEVERITY_TONE[entry.severity]}>{text.severity[entry.severity]}</StatusTag>
      </p>
      {entry.text && <p className="mt-1 max-w-prose break-words whitespace-pre-line">{entry.text}</p>}
      {entry.meva_salut && <p className="mt-1 text-small text-ink-soft">{text.salut}</p>}
    </ReviewItem>
  )
}

function DocumentItem({ participantId, document }: { participantId: string; document: PatientDocument }) {
  return (
    <ReviewItem participantId={participantId} id={document.id} reviewed={document.reviewed} action={text.confirmDocument} done={text.reviewed}>
      <p className="text-small text-ink-soft">{`${text.document}, ${when(document.at)}`}</p>
      <p className="mt-1 text-item">{text.documentType[document.type]}</p>
      <p>{`${document.center}, ${formatDayFull(document.test_date)}`}</p>
      <p className="break-words">{document.file_name}</p>
      {document.note && <p className="mt-1 max-w-prose break-words whitespace-pre-line">{document.note}</p>}
      <p className="mt-1 text-small text-ink-soft">{text.fileExample}</p>
    </ReviewItem>
  )
}

function DeviceItem({ participantId, device }: { participantId: string; device: Device }) {
  return (
    <ReviewItem participantId={participantId} id={device.id} reviewed={device.reviewed} action={text.acceptDevice} done={text.accepted}>
      <p className="text-small text-ink-soft">{`${text.device}, ${when(device.at)}`}</p>
      <p className="mt-1 text-item">{text.deviceType[device.type]}</p>
      <p>{`${device.model}, ${text.since(formatDayFull(device.since))}`}</p>
      <p className="text-small text-ink-soft">{text.deviceOrigin[device.origin]}</p>
    </ReviewItem>
  )
}

interface ReviewItemProps {
  participantId: string
  id: string
  reviewed: Review | null
  action: string
  done: (who: string, when: string) => string
  children: ReactNode
}

/** El que l'equip només ha de mirar i donar per vist: diari, documents i dispositius. */
function ReviewItem({ participantId, id, reviewed, action, done, children }: ReviewItemProps) {
  const canAnswer = useCan()('messages:answer')
  const review = useReviewMessage(participantId)
  return (
    <li className="flex items-start gap-6 py-4">
      <div className="min-w-0 flex-1">
        {children}
        {reviewed && <p className="mt-2 text-small text-ink-soft">{done(reviewed.by, when(reviewed.at))}</p>}
        <ActionError error={review.error} />
      </div>
      {!reviewed &&
        (canAnswer ? (
          <Button variant="secondary" disabled={review.isPending} onClick={() => review.mutate(id)}>
            {action}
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
          <p className="text-small text-ink-soft">{`${text.question}, ${text.questionTopic[question.topic]}, ${when(question.at)}`}</p>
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
