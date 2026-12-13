import { Building2, Check, CheckCheck, Send, Stethoscope, UserPlus, Users, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { usePendingMessages } from '@/api/messages'
import { PERSON_OF } from '@/app/demo-users'
import { useCan, useSession } from '@/app/session'
import { Screen, ScreenTitle } from '@/components/screen'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ca } from '@/i18n/ca'
import { formatDayMonth } from '@/lib/dates'
import { createStore, useStore } from '@/lib/demo-store'
import { patientLabel } from '@/lib/patients'
import { cn } from '@/lib/utils'

/**
 * Xat de la demo: amb pacients, amb l'equip mèdic i amb exteriors de cada assaig.
 * Els missatges dels pacients s'han de confirmar quan algú els llegeix (queda nom i data).
 * Tot és simulat i es manté mentre la pàgina és oberta.
 */

type Kind = 'pacients' | 'equip' | 'exteriors'

interface Message {
  id: string
  author: string
  /** in = rebut; out = enviat des de l'hospital; system = avís del xat. */
  side: 'in' | 'out' | 'system'
  text: string
  at: string
  /** Només per als missatges dels pacients. */
  needsConfirm?: boolean
  confirmed?: { by: string; at: string }
}

interface Conversation {
  id: string
  kind: Kind
  title: string
  subtitle: string
  study?: string
  members: string[]
  messages: Message[]
}

const STUDIES = ['NEURO-RUTA 02', 'ONC-024', 'CARD-012', 'DERM-016']

const m = (id: string, author: string, side: Message['side'], text: string, at: string, extra: Partial<Message> = {}): Message => ({
  id, author, side, text, at, ...extra,
})

const INITIAL: Conversation[] = [
  {
    id: 'p001', kind: 'pacients', title: 'P001 · Maria Puig', subtitle: 'NEURO-RUTA 02 · Selecció', study: 'NEURO-RUTA 02',
    members: ['Maria Puig', 'Coordinació'],
    messages: [
      m('a1', 'Maria Puig', 'in', 'Bon dia, dimarts a quina hora tinc la ressonància?', '31 de gener, 18.02', { needsConfirm: true, confirmed: { by: 'Marta Ferrer', at: '31 de gener de 2027, 18.40' } }),
      m('a2', 'Marta Ferrer', 'out', 'Bon dia Maria, la té dimarts 2 a les 9.00 a la RM 1. Vingui 15 minuts abans.', '31 de gener, 18.42'),
      m('a3', 'Maria Puig', 'in', 'Gràcies. He de venir en dejú?', '1 de febrer, 07.55', { needsConfirm: true }),
    ],
  },
  {
    id: 'p005', kind: 'pacients', title: 'P005 · Rosa Font', subtitle: 'NEURO-RUTA 02 · Selecció', study: 'NEURO-RUTA 02',
    members: ['Rosa Font', 'Coordinació'],
    messages: [
      m('b1', 'Rosa Font', 'in', 'Em trobo una mica marejada des d’ahir, és normal?', '1 de febrer, 08.10', { needsConfirm: true }),
      m('b2', 'Rosa Font', 'in', 'També volia saber si puc prendre paracetamol.', '1 de febrer, 08.11', { needsConfirm: true }),
    ],
  },
  {
    id: 'p008', kind: 'pacients', title: 'P008 · Francesc Mas', subtitle: 'NEURO-RUTA 02 · Selecció', study: 'NEURO-RUTA 02',
    members: ['Francesc Mas', 'Coordinació'],
    messages: [
      m('c1', 'Francesc Mas', 'in', 'El dia 9 potser no podré venir a la ressonància, tinc un compromís familiar.', '30 de gener, 12.20', { needsConfirm: true, confirmed: { by: 'Marta Ferrer', at: '30 de gener de 2027, 12.35' } }),
      m('c2', 'Marta Ferrer', 'out', 'Entesos, Francesc. Si al final no pot, avisi’ns i buscarem un altre dia.', '30 de gener, 12.36'),
    ],
  },
  {
    id: 'p006', kind: 'pacients', title: 'P006 · Antoni Serra', subtitle: 'NEURO-RUTA 02 · Selecció', study: 'NEURO-RUTA 02',
    members: ['Antoni Serra', 'Coordinació'],
    messages: [
      m('d1', 'Antoni Serra', 'in', 'He rebut la carta del consentiment. La porto signada el dia de la visita?', '1 de febrer, 09.02', { needsConfirm: true }),
    ],
  },
  {
    id: 'eq-unitat', kind: 'equip', title: 'Unitat de Memòria', subtitle: 'Tot l’equip', members: ['Coordinació', 'Dra. Laia Martí', 'Dr. Pau Riera', 'Sílvia Prat', 'Oriol Camps'],
    messages: [
      m('e1', 'Dra. Laia Martí', 'in', 'Recordeu que demà la RM 1 no està disponible de 9 a 13 h.', '1 de febrer, 08.05'),
      m('e2', 'Marta Ferrer', 'out', 'Rebut. Ja estem movent les cites afectades.', '1 de febrer, 08.12'),
    ],
  },
  {
    id: 'eq-neuro', kind: 'equip', title: 'Neurologia', subtitle: 'Dra. Laia Martí, Dr. Pau Riera', members: ['Coordinació', 'Dra. Laia Martí', 'Dr. Pau Riera'],
    messages: [m('f1', 'Dr. Pau Riera', 'in', 'Puc veure la P005 avui a les 12.10 si cal.', '1 de febrer, 08.40')],
  },
  {
    id: 'eq-inf', kind: 'equip', title: 'Infermeria', subtitle: 'Sílvia Prat, Oriol Camps', members: ['Coordinació', 'Sílvia Prat', 'Oriol Camps'],
    messages: [m('g1', 'Sílvia Prat', 'in', 'Les analítiques de dilluns ja són al sistema.', '1 de febrer, 09.10')],
  },
  {
    id: 'ex-neuro', kind: 'exteriors', title: 'NEURO-RUTA 02 · Promotor i CRO', subtitle: '4 participants', study: 'NEURO-RUTA 02',
    members: ['Coordinació', 'Clara Gil (Monitora CRO)', 'Laboratoris Neurum (Promotor)', 'Laboratori central'],
    messages: [
      m('h1', 'Clara Gil (Monitora CRO)', 'in', 'La visita de monitorització serà el 10 de febrer. Necessitaré els quaderns de la visita de selecció.', '31 de gener, 16.30'),
      m('h2', 'Marta Ferrer', 'out', 'Perfecte, els tindrem preparats.', '31 de gener, 16.45'),
    ],
  },
  {
    id: 'ex-onc', kind: 'exteriors', title: 'ONC-024 · Farmàcia hospitalària', subtitle: '2 participants', study: 'ONC-024',
    members: ['Coordinació', 'Farmàcia hospitalària'],
    messages: [m('i1', 'Farmàcia hospitalària', 'in', 'Ha arribat la medicació de l’estudi. Queda a la nevera 3.', '1 de febrer, 08.30')],
  },
  {
    id: 'ex-card', kind: 'exteriors', title: 'CARD-012 · Laboratori extern', subtitle: '2 participants', study: 'CARD-012',
    members: ['Coordinació', 'CardioLab (Laboratori extern)'],
    messages: [],
  },
]

const chatStore = createStore<Conversation[]>(INITIAL)

const clock = () => {
  const date = new Date()
  return `${String(date.getHours()).padStart(2, '0')}.${String(date.getMinutes()).padStart(2, '0')}`
}

const pendingOf = (conversation: Conversation) =>
  conversation.messages.filter((message) => message.needsConfirm && !message.confirmed).length

const TABS: { kind: Kind; label: string; detail: string; icon: LucideIcon }[] = [
  { kind: 'pacients', label: 'Xat amb el pacient', detail: 'Cada missatge del pacient s’ha de confirmar quan es llegeix.', icon: Users },
  { kind: 'equip', label: 'Xat amb l’equip mèdic', detail: 'Converses internes de la unitat.', icon: Stethoscope },
  { kind: 'exteriors', label: 'Xat amb exteriors', detail: 'Promotors, CRO, laboratoris i altres implicats de cada assaig. Es pot afegir gent.', icon: Building2 },
]

export function ChatScreen() {
  const { user, now } = useSession()
  const me = PERSON_OF[user.id] ?? user.display_name
  const conversations = useStore(chatStore)
  const can = useCan()
  // El que els pacients envien de debò des de la seva app. Es llegeix i es contesta a la seva fitxa.
  const fromApp = usePendingMessages({ enabled: can('messages:view') }).data ?? []
  const [kind, setKind] = useState<Kind>('pacients')
  const [openId, setOpenId] = useState<Record<Kind, string>>({ pacients: 'p001', equip: 'eq-unitat', exteriors: 'ex-neuro' })
  const [study, setStudy] = useState<string>('all')
  const [draft, setDraft] = useState('')
  const [adding, setAdding] = useState(false)
  const [newName, setNewName] = useState('')
  const [newOrg, setNewOrg] = useState('')

  const today = `${formatDayMonth(now)}`
  const stamp = () => ({ short: `${today}, ${clock()}`, long: `${today} de ${now.slice(0, 4)}, ${clock()}` })

  const list = conversations.filter((c) => c.kind === kind && (kind !== 'exteriors' || study === 'all' || c.study === study))
  const current = conversations.find((c) => c.id === openId[kind] && list.includes(c)) ?? list[0]
  const tab = TABS.find((t) => t.kind === kind)!

  const update = (id: string, change: (c: Conversation) => Conversation) =>
    chatStore.set((all) => all.map((c) => (c.id === id ? change(c) : c)))

  const confirm = (conversationId: string, messageId: string) => {
    const at = stamp().long
    update(conversationId, (c) => ({
      ...c,
      messages: c.messages.map((message) => (message.id === messageId ? { ...message, confirmed: { by: me, at } } : message)),
    }))
  }
  const send = () => {
    const text = draft.trim()
    if (!text || !current) return
    update(current.id, (c) => ({ ...c, messages: [...c.messages, m(`n${Date.now()}`, me, 'out', text, stamp().short)] }))
    setDraft('')
  }
  const addPerson = () => {
    const name = newName.trim()
    if (!name || !current) return
    const label = newOrg.trim() ? `${name} (${newOrg.trim()})` : name
    update(current.id, (c) => ({
      ...c,
      members: [...c.members, label],
      subtitle: `${c.members.length + 1} participants`,
      messages: [...c.messages, m(`s${Date.now()}`, me, 'system', `${me} ha afegit ${label} al xat.`, stamp().short)],
    }))
    setNewName('')
    setNewOrg('')
    setAdding(false)
  }

  return (
    <Screen name="Xat" fit>
      <ScreenTitle detail="Missatges amb pacients, amb l’equip mèdic i amb exteriors de cada assaig.">Xat</ScreenTitle>

      <div role="tablist" aria-label="Tipus de xat" className="mb-4 flex flex-wrap gap-2">
        {TABS.map(({ kind: k, label, icon: Icon }) => {
          const pending = k === 'pacients' ? conversations.filter((c) => c.kind === k).reduce((sum, c) => sum + pendingOf(c), fromApp.length) : 0
          return (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={kind === k}
              onClick={() => { setKind(k); setAdding(false) }}
              className={cn(
                'flex items-center gap-2 rounded-control border-2 px-3 py-2 text-item font-semibold',
                kind === k ? 'border-brand bg-brand-soft text-brand-strong' : 'border-line text-ink-soft hover:bg-page',
              )}
            >
              <Icon className="size-4.5" aria-hidden />
              {label}
              {pending > 0 && (
                <span className="rounded-full bg-critical px-1.5 text-mini font-bold text-white" title="Missatges per confirmar">{pending}</span>
              )}
            </button>
          )
        })}
      </div>
      <p className="mb-3 text-small text-ink-soft">{tab.detail}</p>

      <div className="flex min-h-[460px] flex-1 overflow-hidden rounded-panel border border-line">
        <aside className="flex w-80 shrink-0 flex-col border-r border-line bg-page">
          {kind === 'exteriors' && (
            <div className="border-b border-line p-3">
              <label className="text-mini font-semibold text-ink-soft" htmlFor="xat-assaig">Assaig</label>
              <select
                id="xat-assaig"
                value={study}
                onChange={(event) => setStudy(event.target.value)}
                className="mt-1 h-9 w-full rounded-control border border-field bg-surface px-2 text-item"
              >
                <option value="all">Tots els assajos</option>
                {STUDIES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          )}
          <ul className="flex-1 overflow-y-auto">
            {kind === 'pacients' && fromApp.map((item) => (
              <li key={`app-${item.participant_id}`}>
                <Link
                  to={`/participants/${item.participant_id}?vista=missatges`}
                  className={cn(
                    'flex flex-col gap-0.5 border-b border-l-4 border-line px-4 py-3 hover:bg-surface',
                    item.severe ? 'border-l-critical bg-critical-bg' : 'border-l-brand',
                  )}
                >
                  <span className="truncate text-item font-semibold">{patientLabel(item.participant_id)}</span>
                  <span className={cn('text-mini font-semibold', item.severe ? 'text-critical' : 'text-brand-strong')}>
                    {item.severe ? 'Des de l’app del pacient · Greu' : 'Des de l’app del pacient'}
                  </span>
                  <span className="text-small text-ink-soft">
                    {ca.notices.messages(item.participant_id, item.diary, item.questions, item.shared)}
                  </span>
                </Link>
              </li>
            ))}
            {list.length === 0 && <li className="p-4 text-small text-ink-soft">Encara no hi ha cap xat d’aquest assaig.</li>}
            {list.map((c) => {
              const last = c.messages.at(-1)
              const pending = pendingOf(c)
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => { setOpenId({ ...openId, [kind]: c.id }); setAdding(false) }}
                    className={cn(
                      'flex w-full flex-col gap-0.5 border-b border-line px-4 py-3 text-left',
                      current?.id === c.id ? 'bg-brand-soft' : 'hover:bg-surface',
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-item font-semibold">{c.title}</span>
                      {pending > 0 && (
                        <span className="shrink-0 rounded-full bg-critical px-1.5 text-mini font-bold text-white" title="Per confirmar">{pending}</span>
                      )}
                    </span>
                    <span className="truncate text-mini text-ink-soft">{c.subtitle}</span>
                    {last && <span className="truncate text-small text-ink-soft">{last.side === 'out' ? 'Tu: ' : ''}{last.text}</span>}
                  </button>
                </li>
              )
            })}
          </ul>
        </aside>

        {current ? (
          <section className="flex min-w-0 flex-1 flex-col bg-surface" aria-label={current.title}>
            <header className="flex items-start gap-3 border-b border-line px-5 py-3">
              <div className="min-w-0 flex-1">
                <h2 className="text-section">{current.title}</h2>
                <p className="truncate text-small text-ink-soft">{current.members.join(' · ')}</p>
              </div>
              {kind === 'pacients' && pendingOf(current) > 0 && (
                <span className="shrink-0 rounded-control bg-warning-bg px-2 py-1 text-small font-semibold text-warning">
                  {pendingOf(current)} per confirmar
                </span>
              )}
              {kind === 'exteriors' && (
                <Button variant="secondary" onClick={() => setAdding(!adding)}>
                  <UserPlus aria-hidden /> Afegir persona
                </Button>
              )}
            </header>

            {adding && (
              <form
                className="flex flex-wrap items-end gap-2 border-b border-line bg-page px-5 py-3"
                onSubmit={(event) => { event.preventDefault(); addPerson() }}
              >
                <label className="flex flex-col gap-1 text-mini font-semibold text-ink-soft">
                  Nom
                  <Input value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="p. ex. Joan Riba" className="w-56" autoFocus />
                </label>
                <label className="flex flex-col gap-1 text-mini font-semibold text-ink-soft">
                  Entitat o rol
                  <Input value={newOrg} onChange={(event) => setNewOrg(event.target.value)} placeholder="p. ex. Comitè d’ètica" className="w-56" />
                </label>
                <Button type="submit" disabled={!newName.trim()}>Afegir</Button>
                <Button type="button" variant="secondary" onClick={() => setAdding(false)}>Cancel·lar</Button>
              </form>
            )}

            <ol className="flex flex-1 flex-col gap-3 overflow-y-auto px-5 py-4">
              {current.messages.length === 0 && <li className="text-small text-ink-soft">Encara no hi ha missatges.</li>}
              {current.messages.map((message) =>
                message.side === 'system' ? (
                  <li key={message.id} className="self-center rounded-full bg-page px-3 py-1 text-mini text-ink-soft">
                    {message.text} · {message.at}
                  </li>
                ) : (
                  <li key={message.id} className={cn('flex max-w-[70%] flex-col gap-1', message.side === 'out' ? 'self-end items-end' : 'self-start')}>
                    <span className="text-mini text-ink-soft">{message.author} · {message.at}</span>
                    <p
                      className={cn(
                        'rounded-panel px-3 py-2 text-item',
                        message.side === 'out' ? 'bg-brand-action text-white' : 'border border-line bg-page',
                        message.needsConfirm && !message.confirmed && 'border-warning bg-warning-bg',
                      )}
                    >
                      {message.text}
                    </p>
                    {message.needsConfirm && (
                      message.confirmed ? (
                        <span className="flex items-center gap-1 text-mini font-semibold text-brand-strong">
                          <CheckCheck className="size-3.5" aria-hidden />
                          Llegit i confirmat per {message.confirmed.by} · {message.confirmed.at}
                        </span>
                      ) : (
                        <span className="flex items-center gap-2">
                          <span className="text-mini font-semibold text-warning">Pendent de confirmar la lectura</span>
                          <Button variant="secondary" className="h-7 px-2 text-small" onClick={() => confirm(current.id, message.id)}>
                            <Check aria-hidden /> Confirmar lectura
                          </Button>
                        </span>
                      )
                    )}
                  </li>
                ),
              )}
            </ol>

            <form
              className="flex gap-2 border-t border-line px-5 py-3"
              onSubmit={(event) => { event.preventDefault(); send() }}
            >
              <Input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder={`Escriu a ${current.title}`}
                aria-label="Missatge"
                className="flex-1"
              />
              <Button type="submit" disabled={!draft.trim()}>
                <Send aria-hidden /> Enviar
              </Button>
            </form>
          </section>
        ) : (
          <div className="flex flex-1 items-center justify-center text-ink-soft">Tria un xat.</div>
        )}
      </div>
      <p className="mt-2 text-mini text-ink-soft">Xat simulat amb dades d’exemple: no s’envia res a ningú.</p>
    </Screen>
  )
}
