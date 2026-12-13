import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { ApiRequestError } from '@/api/client'
import type {
  NewPortalRequest, PortalVisit, RequestKind, RequestPreferences, RequestReason, TeamContact,
} from '@/api/portal-contract'
import { Textarea } from '@/components/ui/input'
import { formatDayLong, formatTime, weekdayName } from '@/lib/dates'
import { upperFirst } from '@/lib/text'
import { isOpenRequest, usePortalSession, useSendRequest, useVisit } from './api'
import { Choice, Choices } from './choices'
import { BigButton, PortalQuery, SendError } from './components'
import { RequestStatus } from './request-status'
import { HubScreen } from './hub'
import { bringIntoView } from './scroll'
import { text } from './text'

const KINDS: RequestKind[] = ['change_day', 'change_time', 'cancel']
const REASONS: RequestReason[] = ['ill', 'other_appointment', 'companion', 'other']
const PARTS: RequestPreferences['part'][] = ['early', 'late', 'any']
const WORKDAYS = [1, 2, 3, 4, 5]
const CONTACTS: TeamContact[] = ['unit', 'coordination']
const WHOLE_DAY = 'day'
const NOTE_MAX = 500

export function RequestScreen() {
  const date = useParams().date!
  const { kind } = usePortalSession()
  const visit = useVisit(date)
  return (
    <HubScreen
      crumb={text.request.crumb}
      title={kind === 'participant' ? text.request.title : text.request.titleRelative}
      back={{ to: `/pacient/visites/${date}`, label: text.request.back }}
    >
      <PortalQuery query={visit}>{(data) => <Request visit={data} />}</PortalQuery>
    </HubScreen>
  )
}

function Request({ visit }: { visit: PortalVisit }) {
  // Només compta en obrir: si la visita canvia mentre escriu, ho sabrà en enviar i no perdrà el que ha escrit.
  const [allowed] = useState(visit.can_request)
  if (isOpenRequest(visit.request)) return <Sent visit={visit} focus={allowed} />
  if (allowed) return <Questions visit={visit} />
  return (
    <>
      <p className="text-portal-lead">{text.request.notAllowed}</p>
      <BigButton asChild variant="secondary" className="mt-6">
        <Link to="/pacient/visites">{text.request.seeVisits}</Link>
      </BigButton>
    </>
  )
}

function Sent({ visit, focus }: { visit: PortalVisit; focus: boolean }) {
  return (
    <>
      <StepTitle focus={focus}>{upperFirst(formatDayLong(visit.date))}</StepTitle>
      <div role="status" className="my-5">
        <RequestStatus request={visit.request} />
      </div>
      <BigButton asChild>
        <Link to={`/pacient/visites/${visit.date}`}>{text.request.backToVisit}</Link>
      </BigButton>
    </>
  )
}

/** El títol rep el focus en canviar de pas, perquè un lector de pantalla llegeixi la pregunta nova. */
function StepTitle({ focus, children }: { focus: boolean; children: ReactNode }) {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (focus) bringIntoView(title.current)
  }, [focus])
  return (
    <h2 ref={title} tabIndex={-1} className="text-portal-date font-semibold text-balance outline-none">
      {children}
    </h2>
  )
}

type Step = 'kind' | 'what' | 'reason' | 'when' | 'summary'

/** Una pregunta per pantalla. El pas és a l'adreça: el botó enrere del mòbil torna a la pregunta anterior. */
function Questions({ visit }: { visit: PortalVisit }) {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const send = useSendRequest(visit.date)
  const sending = useRef(false)
  const [kind, setKind] = useState<RequestKind>()
  const [what, setWhat] = useState(WHOLE_DAY)
  const [reason, setReason] = useState<RequestReason>()
  const [contacts, setContacts] = useState<TeamContact[]>([])
  const [note, setNote] = useState('')
  const [weekdays, setWeekdays] = useState<number[]>([])
  const [part, setPart] = useState<RequestPreferences['part']>('any')
  const [missing, setMissing] = useState(false)
  const [moved, setMoved] = useState(false)

  // Amb una sola prova no cal preguntar si és tot el dia.
  const steps: Step[] = (['kind', 'what', 'reason', 'when', 'summary'] as const).filter(
    (item) => !(item === 'what' && visit.steps.length < 2) && !(item === 'when' && kind === 'cancel'),
  )
  const whatLabels = Object.fromEntries([
    [WHOLE_DAY, text.request.wholeDay],
    ...visit.steps.map(({ id, start, guide }) => [id, text.request.onlyTest(formatTime(start), guide.name)]),
  ]) as Record<string, string>
  // No es pot saltar cap pregunta, encara que s'obri l'adreça d'un pas posterior.
  const furthest = !kind ? 1 : !reason ? steps.indexOf('reason') + 1 : steps.length
  const position = Math.max(1, Math.min(Number(params.get('pas')) || 1, furthest))
  const step = steps[position - 1]!
  const preferences = kind === 'cancel' ? null : { weekdays: kind === 'change_day' ? weekdays : [], part }

  const forward = () => {
    const answered = step === 'kind' ? kind : step === 'reason' ? reason : true
    setMissing(!answered)
    if (answered) {
      setMoved(true)
      setParams({ pas: String(position + 1) })
    }
  }
  const submit = () => {
    // Un segon toc arriba abans que el botó es desactivi.
    if (sending.current || !kind || !reason) return
    sending.current = true
    const body: NewPortalRequest = {
      visit_date: visit.date, kind, reason, note: note.trim(), preferences,
      appointment_id: what === WHOLE_DAY ? null : what, whatsapp: contacts,
    }
    send.mutate(body, { onSettled: () => (sending.current = false) })
  }

  const changed = send.error instanceof ApiRequestError && (send.error.status === 404 || send.error.status === 422)
  const title = step === 'when' && kind === 'change_time' ? text.request.whenTime : text.request.steps[step]
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (step === 'summary') submit()
        else forward()
      }}
    >
      <p className="font-semibold text-brand-strong">{upperFirst(formatDayLong(visit.date))}</p>
      <p className="text-ink-soft">{text.request.position(position, steps.length)}</p>
      <div className="mt-3">
        <StepTitle key={step} focus={moved}>{title}</StepTitle>
      </div>

      <div className="mt-4 flex flex-col gap-3">
        {step === 'kind' && (
          <Choices name="kind" label={title} options={KINDS} labels={text.request.kind} value={kind} onChange={setKind} />
        )}
        {step === 'what' && (
          <Choices name="what" label={title} options={Object.keys(whatLabels)} labels={whatLabels} value={what} onChange={setWhat} />
        )}
        {step === 'reason' && (
          <>
            <Choices name="reason" label={title} options={REASONS} labels={text.request.reason} value={reason} onChange={setReason} />
            <label className="mt-2 block">
              <span className="font-semibold">{text.request.note}</span>
              <Textarea
                className="mt-2 min-h-24 px-4 py-3 text-portal"
                maxLength={NOTE_MAX}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </label>
          </>
        )}
        {step === 'when' && (
          <>
            {kind === 'change_day' && (
              <fieldset className="flex min-w-0 flex-col gap-3">
                <legend className="mb-3">{text.request.anyDay}</legend>
                {WORKDAYS.map((day) => (
                  <Choice
                    key={day}
                    type="checkbox"
                    label={upperFirst(weekdayName(day))}
                    checked={weekdays.includes(day)}
                    onChange={() =>
                      setWeekdays(weekdays.includes(day) ? weekdays.filter((item) => item !== day) : [...weekdays, day].sort())
                    }
                  />
                ))}
              </fieldset>
            )}
            <p className={kind === 'change_day' ? 'mt-3 font-semibold' : 'sr-only'} aria-hidden>{text.request.partTitle}</p>
            <Choices name="part" label={text.request.partTitle} options={PARTS} labels={text.request.part} value={part} onChange={setPart} />
          </>
        )}
        {step === 'summary' && kind && reason && (
          <>
          <dl className="divide-y divide-line border-y border-line">
            <Line label={text.request.steps.kind}>{text.request.kind[kind]}</Line>
            {steps.includes('what') && <Line label={text.request.steps.what}>{whatLabels[what]}</Line>}
            <Line label={text.request.steps.reason}>
              <p>{text.request.reason[reason]}</p>
              {note.trim() && <p className="break-words whitespace-pre-line">{note.trim()}</p>}
            </Line>
            {preferences && <Line label={text.request.whenSummary}>{text.request.preferences(preferences)}</Line>}
          </dl>
          <fieldset className="mt-3 flex min-w-0 flex-col gap-3">
            <legend className="mb-3 font-semibold">{text.request.whatsapp}</legend>
            {CONTACTS.map((contact) => (
              <Choice
                key={contact}
                type="checkbox"
                label={text.request.contact[contact]}
                checked={contacts.includes(contact)}
                onChange={() =>
                  setContacts(contacts.includes(contact) ? contacts.filter((item) => item !== contact) : [...contacts, contact])
                }
              />
            ))}
            <p className="text-ink-soft">{text.request.whatsappExample}</p>
          </fieldset>
          </>
        )}
      </div>

      <p className="mt-5 rounded-control bg-info-bg px-4 py-3 font-semibold text-info">{text.request.kept}</p>

      <div className="mt-5 flex flex-col gap-3">
        {missing && (
          <p role="alert" className="rounded-control bg-critical-bg px-4 py-3 text-critical">
            {text.request.missing}
          </p>
        )}
        {changed ? (
          <>
            <p role="alert" className="rounded-control bg-critical-bg px-4 py-3 text-critical">{text.request.changed}</p>
            <BigButton asChild>
              <Link to="/pacient/visites">{text.request.seeVisits}</Link>
            </BigButton>
          </>
        ) : (
          <>
            <SendError error={send.error} />
            <BigButton type="submit" disabled={send.isPending}>
              {step !== 'summary' ? text.request.next : send.isPending ? text.confirm.sending : text.request.send}
            </BigButton>
            {position > 1 && (
              <BigButton type="button" variant="secondary" disabled={send.isPending} onClick={() => void navigate(-1)}>
                {text.request.previous}
              </BigButton>
            )}
          </>
        )}
      </div>
    </form>
  )
}

const Line = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="py-3">
    <dt className="text-ink-soft">{label}</dt>
    <dd className="font-semibold">{children}</dd>
  </div>
)
