import { Plus } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { useState } from 'react'
import { Navigate } from 'react-router'
import type { Device, DeviceOrigin, DeviceType } from '@/api/portal-contract'
import { dayOf } from '@/lib/dates'
import { useAddDevice, useDevices, usePortalSession, useRemoveDevice } from './api'
import { Choices } from './choices'
import { BigButton, PortalDialog, PortalQuery, PortalScreen, ReviewState, SendError, Sent } from './components'
import { StepForm, TextField } from './form'
import { text } from './text'

const TYPES = Object.keys(text.devices.type) as DeviceType[]
const ORIGINS = Object.keys(text.devices.origin) as DeviceOrigin[]

/** Només és del participant: un familiar que obri l'adreça torna a Inici. */
export function DevicesScreen() {
  const isParticipant = usePortalSession().kind === 'participant'
  if (!isParticipant) return <Navigate to="/pacient" replace />
  return (
    <PortalScreen title={text.devices.title} back={{ to: '/pacient', label: text.status.goHome }}>
      <Devices />
    </PortalScreen>
  )
}

function Devices() {
  const devices = useDevices()
  const [view, setView] = useState<'start' | 'adding' | 'sent'>('start')
  return (
    <>
      {view === 'adding' ? (
        <AddDevice onCancel={() => setView('start')} onSent={() => setView('sent')} />
      ) : (
        <div className="flex flex-col gap-4">
          {view === 'sent' ? <Sent>{text.devices.sent}</Sent> : <p>{text.devices.intro}</p>}
          <BigButton variant={view === 'sent' ? 'secondary' : 'primary'} onClick={() => setView('adding')}>
            <Plus aria-hidden />
            {text.devices.add}
          </BigButton>
        </div>
      )}
      <section aria-labelledby="dispositius" className="mt-10">
        <h2 id="dispositius" className="text-portal-lead font-semibold">{text.devices.list}</h2>
        <PortalQuery query={devices}>
          {(items) =>
            items.length === 0 ? (
              <p className="mt-2 text-ink-soft">{text.devices.empty}</p>
            ) : (
              <ul aria-labelledby="dispositius" className="mt-2 divide-y divide-line border-y border-line">
                {items.map((item) => (
                  <DeviceItem key={item.id} device={item} />
                ))}
              </ul>
            )
          }
        </PortalQuery>
      </section>
    </>
  )
}

const DeviceItem = ({ device }: { device: Device }) => (
  <li className="py-4">
    <h3 className="font-semibold">{text.devices.type[device.type]}</h3>
    <p>{text.devices.detail(device.model, device.since)}</p>
    <p className="text-ink-soft">{text.devices.origin[device.origin]}</p>
    <ReviewState done={device.reviewed !== null}>{text.devices.reviewed(device.reviewed)}</ReviewState>
    <RemoveDevice device={device} />
  </li>
)

function RemoveDevice({ device }: { device: Device }) {
  const remove = useRemoveDevice(device.id)
  return (
    <DialogPrimitive.Root>
      <DialogPrimitive.Trigger asChild>
        <BigButton variant="danger" className="mt-3" aria-label={text.devices.removeLabel(device.model)}>
          {text.devices.remove}
        </BigButton>
      </DialogPrimitive.Trigger>
      <PortalDialog title={text.devices.removeTitle(device.model)}>
        <DialogPrimitive.Description className="sr-only">{text.devices.type[device.type]}</DialogPrimitive.Description>
        <div className="mt-6 flex flex-col gap-3">
          <SendError error={remove.error} />
          <BigButton variant="danger" disabled={remove.isPending} onClick={() => remove.mutate()}>
            {remove.isPending ? text.confirm.sending : text.devices.removeYes}
          </BigButton>
          <DialogPrimitive.Close asChild>
            <BigButton variant="secondary" disabled={remove.isPending}>{text.devices.removeNo}</BigButton>
          </DialogPrimitive.Close>
        </div>
      </PortalDialog>
    </DialogPrimitive.Root>
  )
}

function AddDevice({ onSent, onCancel }: { onSent: () => void; onCancel: () => void }) {
  const today = dayOf(usePortalSession().now)
  const add = useAddDevice()
  const [type, setType] = useState<DeviceType>()
  const [model, setModel] = useState('')
  const [since, setSince] = useState('')
  const [origin, setOrigin] = useState<DeviceOrigin>()
  return (
    <StepForm
      send={text.devices.send}
      pending={add.isPending}
      error={add.error}
      onCancel={onCancel}
      onSend={() => {
        if (type && origin) add.mutate({ type, model, since, origin }, { onSuccess: onSent })
      }}
      steps={[
        {
          title: text.devices.steps.type,
          problem: type ? null : text.devices.missingType,
          content: (
            <Choices
              name="device-type"
              label={text.devices.steps.type}
              options={TYPES}
              labels={text.devices.type}
              value={type}
              onChange={setType}
            />
          ),
        },
        {
          title: text.devices.steps.model,
          problem: !model.trim() || !since ? text.devices.missingModel : since > today ? text.material.future : null,
          content: (
            <>
              <TextField label={text.devices.model} help={text.devices.modelExample} maxLength={80} value={model} onChange={setModel} />
              <TextField label={text.devices.since} type="date" max={today} value={since} onChange={setSince} />
            </>
          ),
        },
        {
          title: text.devices.steps.origin,
          problem: origin ? null : text.devices.missingOrigin,
          content: (
            <Choices
              name="device-origin"
              label={text.devices.steps.origin}
              options={ORIGINS}
              labels={text.devices.origin}
              value={origin}
              onChange={setOrigin}
            />
          ),
        },
      ]}
    />
  )
}
