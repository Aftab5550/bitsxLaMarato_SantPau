import { Bell, CalendarCheck, CircleX, FileCheck, MessageSquare, Watch, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import type { PortalNotice } from '@/api/portal-contract'
import { formatDayLong } from '@/lib/dates'
import { upperFirst } from '@/lib/text'
import { useNotices, useReadNotice } from './api'
import { BigButton, SendError } from './components'
import { text } from './text'

const ICONS: Record<PortalNotice['kind'], LucideIcon> = {
  reminder: Bell, moved: CalendarCheck, cancelled: CircleX, request_rejected: MessageSquare,
  question_answered: MessageSquare, diary_reviewed: MessageSquare,
  document_reviewed: FileCheck, device_accepted: Watch,
}

const useUnread = (wanted: (notice: PortalNotice) => boolean) =>
  useNotices().data?.filter((notice) => !notice.read && wanted(notice)) ?? []

/** El que ha decidit l'equip: va abans que la propera visita, perquè una data pot haver canviat. */
export function TeamNotices() {
  const notices = useUnread((notice) => notice.kind !== 'reminder')
  if (notices.length === 0) return null
  return (
    <section aria-label={text.notices.title} className="mb-6 flex flex-col gap-3">
      {notices.map((notice) => (
        <Notice key={notice.id} notice={notice} />
      ))}
    </section>
  )
}

function Notice({ notice }: { notice: PortalNotice }) {
  const read = useReadNotice(notice.id)
  const Icon = ICONS[notice.kind]
  const { title, detail } = text.notices.of(notice)
  return (
    <div role="status" className="rounded-panel border-2 border-brand-action px-5 py-4">
      <h2 className="flex items-start gap-3 text-portal-lead font-semibold text-balance">
        <Icon className="mt-0.5 size-6 shrink-0 text-brand-action" aria-hidden />
        {title}
      </h2>
      {detail && <p className="mt-1">{detail}</p>}
      <div className="mt-3 flex flex-wrap gap-3">
        {notice.kind === 'moved' && notice.visit_date && (
          <BigButton asChild className="w-auto flex-1 basis-44">
            <Link to={`/pacient/visites/${notice.visit_date}`} onClick={() => read.mutate()}>
              {text.notices.see}
            </Link>
          </BigButton>
        )}
        {notice.kind === 'question_answered' && (
          <BigButton asChild className="w-auto flex-1 basis-44">
            <Link to="/pacient/xat" onClick={() => read.mutate()}>
              {text.notices.seeAnswer}
            </Link>
          </BigButton>
        )}
        <BigButton variant="secondary" className="w-auto flex-1 basis-28" disabled={read.isPending} onClick={() => read.mutate()}>
          {text.notices.ok}
        </BigButton>
      </div>
      <SendError error={read.error} />
    </div>
  )
}

export function Reminders() {
  const reminders = useUnread((notice) => notice.kind === 'reminder').sort((a, b) =>
    a.visit_date!.localeCompare(b.visit_date!),
  )
  if (reminders.length === 0) return null
  return (
    <section aria-labelledby="recordatoris" className="mt-8">
      <h2 id="recordatoris" className="font-semibold text-ink-soft">
        {text.notices.reminders}
      </h2>
      <ul className="mt-2 divide-y divide-line border-y border-line">
        {reminders.map((notice) => (
          <Reminder key={notice.id} notice={notice} />
        ))}
      </ul>
    </section>
  )
}

function Reminder({ notice }: { notice: PortalNotice }) {
  const read = useReadNotice(notice.id)
  return (
    <li className="py-4">
      <h3 className="text-portal-lead font-semibold">{upperFirst(formatDayLong(notice.visit_date!))}</h3>
      <p>{notice.detail}</p>
      {notice.sms && (
        <div className="mt-3 rounded-control bg-page px-4 py-3">
          <p className="font-semibold">{text.notices.smsExample}</p>
          <p className="mt-1">{text.notices.sms(notice)}</p>
        </div>
      )}
      <BigButton
        variant="secondary"
        className="mt-3"
        disabled={read.isPending}
        aria-label={text.notices.okFor(formatDayLong(notice.visit_date!))}
        onClick={() => read.mutate()}
      >
        {text.notices.ok}
      </BigButton>
      <SendError error={read.error} />
    </li>
  )
}
