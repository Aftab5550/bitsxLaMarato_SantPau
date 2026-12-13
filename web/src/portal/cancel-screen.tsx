import { CircleCheck, MessageCircle } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { PortalVisitSummary, RequestReason } from '@/api/portal-contract'
import { Select, Textarea } from '@/components/ui/input'
import { dayOf, formatTime } from '@/lib/dates'
import { upperFirst } from '@/lib/text'
import { isOpenRequest, usePortalSession, useSendRequest, useTrials, useVisit, useVisits } from './api'
import { Choices } from './choices'
import { BigButton, PortalQuery, SendError } from './components'
import { Problem } from './form'
import { HubScreen } from './hub'
import { text } from './text'

const REASONS: RequestReason[] = ['ill', 'other_appointment', 'other']
const NOTE_MAX = 350

/** Cancel·lar una visita o una sola prova. L'avís arriba a l'equip al moment; la resta ho decideix l'equip. */
export function CancelScreen() {
  const { now } = usePortalSession()
  const visits = useVisits()
  const [params] = useSearchParams()
  const today = dayOf(now)
  return (
    <HubScreen title={text.cancel.title} crumb={text.cancel.crumb}>
      <PortalQuery query={visits}>
        {(agenda) => {
          const options = agenda.visits.filter((visit) => visit.date >= today && (visit.can_request || visit.state === 'change_requested'))
          if (options.length === 0) return <p className="rounded-panel bg-page px-5 py-8">{text.request.notAllowed}</p>
          const asked = params.get('dia')
          const first = options.find((visit) => visit.date === asked) ?? options[0]!
          return <CancelForm options={options} first={first.date} />
        }}
      </PortalQuery>
    </HubScreen>
  )
}

function CancelForm({ options, first }: { options: PortalVisitSummary[]; first: string }) {
  const [date, setDate] = useState(first)
  const [step, setStep] = useState('')
  const [reason, setReason] = useState<RequestReason>('ill')
  const [note, setNote] = useState('')
  const [missing, setMissing] = useState(false)
  const [done, setDone] = useState(false)
  const sending = useRef(false)
  const visit = useVisit(date)
  const send = useSendRequest(date)
  // El nom de l'estudi va al missatge de WhatsApp: el demanem ja.
  useTrials()
  const summary = options.find((item) => item.date === date)!

  if (done && visit.data) return <Done visitDate={date} stepId={step} reason={reason} note={note} />

  return (
    <PortalQuery query={visit}>
      {(data) => {
        const already = isOpenRequest(data.request) && data.request.kind === 'cancel'
        return (
          <form
            noValidate
            className="flex flex-col gap-6"
            onSubmit={(event) => {
              event.preventDefault()
              const complete = reason !== 'other' || note.trim() !== ''
              setMissing(!complete)
              if (!complete || sending.current) return
              sending.current = true
              send.mutate(
                { visit_date: date, kind: 'cancel', reason, note, preferences: null, appointment_id: step || null },
                { onSuccess: () => setDone(true), onSettled: () => (sending.current = false) },
              )
            }}
          >
            <section aria-labelledby="quina" className="flex flex-col gap-4 rounded-panel border border-line-strong px-5 py-4">
              <h2 id="quina" className="text-portal-lead font-semibold">{text.cancel.which}</h2>
              <label className="block">
                <span className="text-ink-soft">{text.cancel.day}</span>
                <Select
                  className="mt-1 h-14 w-full text-portal font-semibold"
                  value={date}
                  onChange={(event) => {
                    setDate(event.target.value)
                    setStep('')
                  }}
                >
                  {options.map((item) => (
                    <option key={item.date} value={item.date}>
                      {text.cancel.dayOption(item.date, item.visit_name)}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="block">
                <span className="text-ink-soft">{text.cancel.test}</span>
                <Select
                  className="mt-1 h-14 w-full text-portal font-semibold"
                  value={step}
                  onChange={(event) => setStep(event.target.value)}
                >
                  <option value="">{text.cancel.allTests}</option>
                  {data.steps.map((item) => (
                    <option key={item.id} value={item.id}>{`${formatTime(item.start)} · ${item.guide.name}`}</option>
                  ))}
                </Select>
              </label>
            </section>
            {already || !summary.can_request ? (
              <p role="status" className="rounded-control border-l-4 border-critical bg-critical-bg px-4 py-3">
                {already ? text.home.cancelledByYou : text.request.notAllowed}
              </p>
            ) : (
              <>
                <div>
                  <p aria-hidden className="mb-3 text-portal-lead font-semibold">{text.cancel.why}</p>
                  <Choices
                    name="reason"
                    label={text.cancel.why}
                    options={REASONS}
                    labels={text.cancel.reasons}
                    value={reason}
                    onChange={setReason}
                  />
                </div>
                <label className="block">
                  <span className="font-semibold">{reason === 'other' ? text.cancel.note : text.cancel.noteOptional}</span>
                  <Textarea
                    className="mt-2 min-h-24 px-4 py-3 text-portal"
                    maxLength={NOTE_MAX}
                    placeholder={text.cancel.notePlaceholder}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                  />
                </label>
                <p className="rounded-control bg-brand-soft px-4 py-3 text-brand-strong">{text.cancel.how}</p>
                {missing && <Problem>{text.cancel.missing}</Problem>}
                <SendError error={send.error} />
                <BigButton
                  type="submit"
                  className="bg-critical hover:bg-critical/90 active:bg-critical/90"
                  disabled={send.isPending}
                >
                  {send.isPending ? text.confirm.sending : step ? text.cancel.confirmTest : text.cancel.confirm}
                </BigButton>
              </>
            )}
          </form>
        )
      }}
    </PortalQuery>
  )
}

/** Ja s'ha enviat: ho diu, i ofereix el WhatsApp amb el missatge escrit. */
function Done({ visitDate, stepId, reason, note }: { visitDate: string; stepId: string; reason: RequestReason; note: string }) {
  const { participant_id } = usePortalSession()
  const visit = useVisit(visitDate)
  const trials = useTrials()
  const data = visit.data!
  const step = data.steps.find((item) => item.id === stepId)
  const study = trials.data?.[0]?.name ?? ''
  const message = text.cancel.whatsappText({
    participant: participant_id,
    study,
    what: step ? `${text.progress.name(data.visit_name)} (${step.guide.name})` : text.progress.name(data.visit_name),
    date: visitDate,
    reason: text.cancel.reasons[reason],
    note,
  })
  return (
    <div className="flex flex-col gap-5">
      <div role="status" className="flex flex-col items-center gap-2 text-center">
        <CircleCheck className="size-16 text-brand-action" aria-hidden />
        <h2 className="text-portal-date font-semibold">{step ? text.cancel.doneTest : text.cancel.doneTitle}</h2>
        <p>{text.cancel.doneText}</p>
      </div>
      <div className="rounded-panel border border-line-strong px-5 py-4">
        <p className="font-semibold">{upperFirst(text.cancel.dayOnly(visitDate))}</p>
        <p>
          {step
            ? `${formatTime(step.start)} · ${step.guide.name}`
            : `${text.progress.name(data.visit_name)} · ${formatTime(data.arrival)}`}
        </p>
      </div>
      <p>{text.cancel.whatsapp}</p>
      <BigButton asChild variant="secondary">
        <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
          <MessageCircle aria-hidden />
          {text.cancel.whatsappButton}
          <span className="sr-only">{` (${text.visit.opensOutside})`}</span>
        </a>
      </BigButton>
      <p className="text-ink-soft">{text.request.whatsappExample}</p>
      <BigButton asChild variant="quiet">
        <Link to="/pacient">{text.cancel.back}</Link>
      </BigButton>
    </div>
  )
}
