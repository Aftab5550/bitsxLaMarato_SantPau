import { Dialog as DialogPrimitive } from 'radix-ui'
import { HeartPulse } from 'lucide-react'
import { useId, useState } from 'react'
import { Navigate } from 'react-router'
import type { PortalPermission, Relation, Relative } from '@/api/portal-contract'
import { formatDayLong, formatTime } from '@/lib/dates'
import { upperFirst } from '@/lib/text'
import { useAddRelative, useFamily, usePortalSession, useRemoveRelative, useSetPermissions } from './api'
import { Choice } from './choices'
import { BigButton, PhoneNumber, PortalDialog, PortalQuery, SendError, Sent, SimulatedCall } from './components'
import { FullForm, SelectField, TextField } from './form'
import { HubScreen } from './hub'
import { text } from './text'

const RELATIONS = Object.keys(text.family.relation) as Relation[]
const PERMISSIONS = Object.keys(text.family.permission) as PortalPermission[]

/** Només és del participant: un familiar que obri l'adreça torna a Inici. */
export function FamilyScreen() {
  const isParticipant = usePortalSession().kind === 'participant'
  if (!isParticipant) return <Navigate to="/pacient" replace />
  return (
    <HubScreen title={text.family.hubTitle} crumb={text.family.crumb}>
      <Content />
    </HubScreen>
  )
}

function Content() {
  const family = useFamily()
  const [added, setAdded] = useState<Relative | null>(null)
  return (
    <>
      <p>{text.family.intro}</p>
      <PortalQuery query={family}>
        {({ relatives, history }) => (
          <>
            <h2 className="mt-6 text-portal-date font-semibold">{text.family.listTitle}</h2>
            {relatives.length === 0 && <p className="mt-2 text-ink-soft">{text.family.empty}</p>}
            {relatives.map((relative) => (
              <RelativeCard key={relative.id} relative={relative} />
            ))}
            <div className="mt-6 flex flex-col gap-4">
              {added && relatives.some((item) => item.id === added.id) && (
                <Sent key={added.id}>{text.family.added(titleOf(added), added.code)}</Sent>
              )}
              {/* El formulari sempre a la vista; en afegir algú, torna a sortir buit. */}
              <AddForm key={relatives.length} onAdded={setAdded} />
            </div>
            {history.length > 0 && (
              <section aria-labelledby="historial" className="mt-10">
                <h2 id="historial" className="text-portal-lead font-semibold">{text.family.history}</h2>
                <ul aria-labelledby="historial" className="mt-2 divide-y divide-line border-y border-line">
                  {history.map((event, index) => (
                    // El més nou va primer: comptat des del final, l'índex no canvia.
                    <li key={history.length - index} className="py-3">
                      <p>{text.family.event(event)}</p>
                      <p className="text-ink-soft">
                        {upperFirst(formatDayLong(event.at))}, {formatTime(event.at)}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </PortalQuery>
    </>
  )
}

/** Gestionar les cites sense veure-les no té sentit: es posen i es treuen juntes. */
function toggle(permissions: readonly PortalPermission[], changed: PortalPermission): PortalPermission[] {
  if (permissions.includes(changed)) {
    return permissions.filter(
      (item) => item !== changed && !(changed === 'view_agenda' && item === 'manage_appointments'),
    )
  }
  const added = changed === 'manage_appointments' ? [changed, 'view_agenda' as const] : [changed]
  return [...new Set([...permissions, ...added])]
}

interface PermissionsProps {
  value: readonly PortalPermission[]
  disabled?: boolean
  onChange: (value: PortalPermission[]) => void
}

const Permissions = ({ value, disabled, onChange }: PermissionsProps) => (
  <fieldset className="flex min-w-0 flex-col gap-3" disabled={disabled}>
    <legend className="mb-3 font-semibold">{text.family.can}</legend>
    {PERMISSIONS.map((permission) => (
      <Choice
        key={permission}
        type="checkbox"
        label={text.family.permission[permission]}
        checked={value.includes(permission)}
        onChange={() => onChange(toggle(value, permission))}
      />
    ))}
  </fieldset>
)

/** Cada casella es desa en tocar-la. Mentre s'envia es veu el que ha triat; si falla, torna al que hi havia. */
function RelativeCard({ relative }: { relative: Relative }) {
  const title = useId()
  const save = useSetPermissions(relative.id)
  return (
    <section aria-labelledby={title} className="mt-6 rounded-panel border border-line-strong px-5 py-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 id={title} className="flex-1 text-portal-lead font-semibold">{titleOf(relative)}</h3>
        <span className="rounded-full bg-brand-soft px-3 py-0.5 font-semibold text-brand-strong">{text.family.hasAccess}</span>
      </div>
      {relative.emergency && (
        <p className="mt-1 mb-2 flex w-fit items-center gap-2 rounded-block bg-critical-bg px-2.5 py-1 font-semibold text-critical">
          <HeartPulse className="size-6 shrink-0" aria-hidden />
          {text.family.isEmergency}
        </p>
      )}
      {relative.phone && <PhoneNumber phone={relative.phone} />}
      <p className="mt-2">
        {text.family.code} <strong className="font-semibold">{relative.code}</strong>
      </p>
      <p className="text-ink-soft">
        {relative.last_login ? text.family.lastLogin(formatDayLong(relative.last_login)) : text.family.neverLogin}
      </p>
      {relative.phone && (
        <SimulatedCall
          name={relative.name || relative.label}
          detail={titleOf(relative)}
          phone={relative.phone}
        />
      )}
      <div className="mb-4" />
      <Permissions
        value={save.isPending ? save.variables.permissions : relative.permissions}
        onChange={(permissions) => {
          if (!save.isPending) save.mutate({ permissions })
        }}
      />
      <div className="mt-3">
        <Choice
          type="checkbox"
          label={text.family.emergency}
          checked={save.isPending ? (save.variables.emergency ?? relative.emergency) : relative.emergency}
          onChange={() => {
            if (!save.isPending) save.mutate({ permissions: relative.permissions, emergency: !relative.emergency })
          }}
        />
      </div>
      <div className="mt-3 flex flex-col gap-3">
        <p role="status" className="min-h-7 font-semibold text-brand-strong">
          {save.isPending ? text.confirm.sending : save.isSuccess ? text.family.saved : ''}
        </p>
        <SendError error={save.error} />
        <RemoveAccess relative={relative} />
      </div>
    </section>
  )
}

const titleOf = ({ name, label, relation }: Relative) =>
  text.family.cardTitle(name, label, text.family.relation[relation])

function RemoveAccess({ relative }: { relative: Relative }) {
  const remove = useRemoveRelative(relative.id)
  return (
    <DialogPrimitive.Root>
      <DialogPrimitive.Trigger asChild>
        <BigButton variant="danger">{text.family.remove}</BigButton>
      </DialogPrimitive.Trigger>
      <PortalDialog title={text.family.removeTitle(titleOf(relative))}>
        <DialogPrimitive.Description className="mt-2">{text.family.removeDetail}</DialogPrimitive.Description>
        <div className="mt-6 flex flex-col gap-3">
          <SendError error={remove.error} />
          <BigButton variant="danger" disabled={remove.isPending} onClick={() => remove.mutate()}>
            {remove.isPending ? text.confirm.sending : text.family.removeYes}
          </BigButton>
          <DialogPrimitive.Close asChild>
            <BigButton variant="secondary" disabled={remove.isPending}>{text.family.removeNo}</BigButton>
          </DialogPrimitive.Close>
        </div>
      </PortalDialog>
    </DialogPrimitive.Root>
  )
}

/** Els tres passos, un darrere l'altre. La relació és l'única cosa que surt fora del seu compte. */
function AddForm({ onAdded }: { onAdded: (relative: Relative) => void }) {
  const add = useAddRelative()
  const [relation, setRelation] = useState<Relation>()
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [emergency, setEmergency] = useState(false)
  const [permissions, setPermissions] = useState<PortalPermission[]>(['view_agenda', 'receive_reminders'])
  return (
    <FullForm
      title={text.family.addTitle}
      send={text.family.give}
      pending={add.isPending}
      error={add.error}
      onSend={() => {
        if (!relation) return
        // Els codis van en ordre: la persona nova és sempre l'última.
        add.mutate(
          { relation, permissions, name, phone, emergency },
          { onSuccess: ({ relatives }) => onAdded(relatives.at(-1)!) },
        )
      }}
      steps={[
        {
          title: '',
          problem: !name.trim() ? text.family.missingName : relation ? null : text.family.missing,
          content: (
            <>
              <TextField label={text.family.name} maxLength={80} autoComplete="off" value={name} onChange={setName} />
              <SelectField
                label={text.family.who}
                placeholder={text.family.pick}
                options={RELATIONS}
                labels={text.family.relation}
                value={relation}
                onChange={setRelation}
              />
              <TextField
                label={text.family.phone}
                help={text.family.phoneHelp}
                type="tel"
                maxLength={16}
                autoComplete="off"
                value={phone}
                onChange={setPhone}
              />
              <Choice type="checkbox" label={text.family.emergency} checked={emergency} onChange={() => setEmergency(!emergency)} />
              <p className="text-ink-soft">{text.family.personal}</p>
            </>
          ),
        },
        {
          title: '',
          problem: null,
          content: <Permissions value={permissions} onChange={setPermissions} />,
        },
      ]}
    />
  )
}
