import { CircleX, MessageSquare, Search } from 'lucide-react'
import { Link } from 'react-router'
import type { PortalRequest, PortalVisit } from '@/api/portal-contract'
import { isOpenRequest, usePortalSession } from './api'
import { BigButton } from './components'
import { text } from './text'

/** Com està la petició d'aquesta visita. Si la visita s'ha mogut o anul·lat, ja ho diu la visita. */
export function RequestStatus({ request }: { request: PortalRequest | null }) {
  if (request?.status === 'rejected') {
    return (
      <div className="rounded-panel border border-line-strong px-5 py-4">
        <p className="flex items-start gap-2 font-semibold">
          <CircleX className="mt-0.5 size-6 shrink-0" aria-hidden />
          {text.request.status.rejected}
        </p>
        <p className="mt-1">{text.request.answer(request.answer ?? '')}</p>
      </div>
    )
  }
  if (!isOpenRequest(request)) return null
  const Icon = request.status === 'sent' ? MessageSquare : Search
  return (
    <div className="rounded-panel bg-pending-bg px-5 py-4">
      <p className="flex items-start gap-2 text-portal-lead font-semibold text-pending">
        <Icon className="mt-0.5 size-6 shrink-0" aria-hidden />
        {text.request.status[request.status]}
      </p>
      <p className="mt-1">{text.request.kind[request.kind]}</p>
      {request.appointment_name && <p>{text.request.onlyThis(request.appointment_name)}</p>}
      {request.whatsapp && request.whatsapp.length > 0 && (
        <p>{text.request.whatsappSent(request.whatsapp.map((contact) => text.request.contact[contact]))}</p>
      )}
      <p className="mt-1 font-semibold">{text.request.kept}</p>
    </div>
  )
}

/** Obre el recorregut de canvi o anul·lació. */
/** `prominent`: a Inici, amb vora vermella i el text llarg. */
export function RequestLink({ visit, prominent = false }: { visit: PortalVisit; prominent?: boolean }) {
  const { kind } = usePortalSession()
  if (!visit.can_request) return null
  const label = kind === 'participant' ? text.request.title : text.request.titleRelative
  return (
    <BigButton asChild variant={prominent ? 'danger' : 'quiet'} className="print:hidden">
      {/* A Inici, el participant cancel·la directament; la resta de canvis van per la petició de sempre. */}
      <Link to={prominent && kind === 'participant' ? `/pacient/cancellar?dia=${visit.date}` : `/pacient/no-puc-venir/${visit.date}`}>
        {prominent && kind === 'participant' ? text.home.cannotCome : label}
      </Link>
    </BigButton>
  )
}
