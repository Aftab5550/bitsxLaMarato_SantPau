import { Dialog as DialogPrimitive } from 'radix-ui'
import { useId, useRef, useState } from 'react'
import { Navigate } from 'react-router'
import type { PortalPermission, Relation, Relative } from '@/api/portal-contract'
import { formatDayLong, formatTime } from '@/lib/dates'
import { upperFirst } from '@/lib/text'
import { useAddRelative, useFamily, usePortalSession, useRemoveRelative, useSetPermissions } from './api'
import { Choice, Choices } from './choices'
import { BigButton, PortalDialog, PortalQuery, PortalScreen, SendError, Sent } from './components'
import { text } from './text'

const RELATIONS = Object.keys(text.family.relation) as Relation[]
const PERMISSIONS = Object.keys(text.family.permission) as PortalPermission[]

/** Només és del participant: un familiar que obri l'adreça torna a Inici. */
export function FamilyScreen() {
  const isParticipant = usePortalSession().kind === 'participant'
  if (!isParticipant) return <Navigate to="/pacient" replace />
  return (
    <PortalScreen title={text.family.title} back={{ to: '/pacient', label: text.status.goHome }}>
      <Content />
    </PortalScreen>
  )
}

function Content() {
  const family = useFamily()
  const [adding, setAdding] = useState(false)
  const [added, setAdded] = useState<Relative | null>(null)
  return (
    <>
      <p>{text.family.intro}</p>
      <PortalQuery query={family}>
        {({ relatives, history }) => (
          <>
            {relatives.length === 0 && <p className="mt-6 font-semibold">{text.family.empty}</p>}
            {relatives.map((relative) => (
              <RelativeCard key={relative.id} relative={relative} />
            ))}
            <div className="mt-6 flex flex-col gap-4">
              {added && relatives.some((item) => item.id === added.id) && (
                <Sent key={added.id}>{text.family.added(added.label, added.code)}</Sent>
              )}
              {adding ? (
                <AddForm
                  onCancel={() => setAdding(false)}
                  onAdded={(relative) => {
                    setAdding(false)
                    setAdded(relative)
                  }}
                />
              ) : (
                <BigButton variant={relatives.length === 0 ? 'primary' : 'secondary'} onClick={() => setAdding(true)}>
                  {text.family.add}
                </BigButton>
              )}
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
      <h2 id={title} className="text-portal-lead font-semibold">{relative.label}</h2>
      <p>
        {text.family.code} <strong className="font-semibold">{relative.code}</strong>
      </p>
      <p className="mb-4 text-ink-soft">
        {relative.last_login ? text.family.lastLogin(formatDayLong(relative.last_login)) : text.family.neverLogin}
      </p>
      <Permissions
        value={save.isPending ? save.variables : relative.permissions}
        onChange={(permissions) => {
          if (!save.isPending) save.mutate(permissions)
        }}
      />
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

function RemoveAccess({ relative }: { relative: Relative }) {
  const remove = useRemoveRelative(relative.id)
  return (
    <DialogPrimitive.Root>
      <DialogPrimitive.Trigger asChild>
        <BigButton variant="danger">{text.family.remove}</BigButton>
      </DialogPrimitive.Trigger>
      <PortalDialog title={text.family.removeTitle(relative.label)}>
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

function AddForm({ onAdded, onCancel }: { onAdded: (relative: Relative) => void; onCancel: () => void }) {
  const add = useAddRelative()
  const sending = useRef(false)
  const [relation, setRelation] = useState<Relation>()
  const [permissions, setPermissions] = useState<PortalPermission[]>(['view_agenda', 'receive_reminders'])
  const [missing, setMissing] = useState(false)
  return (
    <form
      noValidate
      className="flex flex-col gap-5 rounded-panel border border-line-strong px-5 py-4"
      onSubmit={(event) => {
        event.preventDefault()
        setMissing(!relation)
        // Un segon toc arriba abans que el botó es desactivi.
        if (!relation || sending.current) return
        sending.current = true
        add.mutate(
          { relation, permissions },
          {
            // Els codis van en ordre: la persona nova és sempre l'última.
            onSuccess: ({ relatives }) => onAdded(relatives.at(-1)!),
            onSettled: () => (sending.current = false),
          },
        )
      }}
    >
      <div>
        <h2 className="mb-1 text-portal-lead font-semibold">{text.family.who}</h2>
        <p className="mb-3 text-ink-soft">{text.family.noName}</p>
        <Choices
          name="relation"
          label={text.family.who}
          options={RELATIONS}
          labels={text.family.relation}
          value={relation}
          onChange={setRelation}
        />
      </div>
      <Permissions value={permissions} onChange={setPermissions} />
      {missing && (
        <p role="alert" className="rounded-control bg-critical-bg px-4 py-3 text-critical">
          {text.family.missing}
        </p>
      )}
      <SendError error={add.error} />
      <div className="flex flex-col gap-3">
        <BigButton type="submit" disabled={add.isPending}>
          {add.isPending ? text.confirm.sending : text.family.give}
        </BigButton>
        <BigButton variant="secondary" disabled={add.isPending} onClick={onCancel}>
          {text.family.cancel}
        </BigButton>
      </div>
    </form>
  )
}
