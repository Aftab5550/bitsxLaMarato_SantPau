import { FileUp, Pill } from 'lucide-react'
import { useState } from 'react'
import { Navigate } from 'react-router'
import type { DocumentType, Medication, PatientDocument } from '@/api/portal-contract'
import { Textarea } from '@/components/ui/input'
import { dayOf } from '@/lib/dates'
import { useAddPatientDocument, useMedication, usePatientDocuments, usePortalSession } from './api'
import { Choices } from './choices'
import { BigButton, PortalQuery, PortalScreen, ReviewState, Sent } from './components'
import { StepForm, TextField } from './form'
import { HospitalDocuments } from './help-screen'
import { text } from './text'

const TYPES = Object.keys(text.material.type) as DocumentType[]
const NOTE_MAX = 1000

/** Només és del participant: un familiar que obri l'adreça torna a Inici. */
export function MaterialScreen() {
  const isParticipant = usePortalSession().kind === 'participant'
  if (!isParticipant) return <Navigate to="/pacient" replace />
  return (
    <PortalScreen title={text.material.title} back={{ to: '/pacient', label: text.status.goHome }}>
      <MyDocuments />
      <ActiveMedication />
      <HospitalDocuments title={text.material.hospital} />
    </PortalScreen>
  )
}

function MyDocuments() {
  const documents = usePatientDocuments()
  const [view, setView] = useState<'start' | 'adding' | 'sent'>('start')
  return (
    <>
      {view === 'adding' ? (
        <AddDocument onCancel={() => setView('start')} onSent={() => setView('sent')} />
      ) : (
        <div className="flex flex-col gap-4">
          {view === 'sent' ? <Sent>{text.material.sent}</Sent> : <p>{text.material.addIntro}</p>}
          <BigButton variant={view === 'sent' ? 'secondary' : 'primary'} onClick={() => setView('adding')}>
            <FileUp aria-hidden />
            {text.material.add}
          </BigButton>
        </div>
      )}
      <section aria-labelledby="documents" className="mt-10">
        <h2 id="documents" className="text-portal-lead font-semibold">{text.material.list}</h2>
        <PortalQuery query={documents}>
          {(items) =>
            items.length === 0 ? (
              <p className="mt-2 text-ink-soft">{text.material.empty}</p>
            ) : (
              <ul aria-labelledby="documents" className="mt-2 divide-y divide-line border-y border-line">
                {items.map((item) => (
                  <Document key={item.id} document={item} />
                ))}
              </ul>
            )
          }
        </PortalQuery>
      </section>
    </>
  )
}

const Document = ({ document }: { document: PatientDocument }) => (
  <li className="py-4">
    <h3 className="font-semibold">{text.material.type[document.type]}</h3>
    <p>{text.material.from(document.center, document.test_date)}</p>
    <p className="text-ink-soft">{document.file_name}</p>
    {document.note && <p className="mt-1 whitespace-pre-line">{document.note}</p>}
    {document.security_checked && <ReviewState done>{text.material.security}</ReviewState>}
    <ReviewState done={document.reviewed !== null}>{text.material.reviewed(document.reviewed)}</ReviewState>
  </li>
)

function AddDocument({ onSent, onCancel }: { onSent: () => void; onCancel: () => void }) {
  const today = dayOf(usePortalSession().now)
  const add = useAddPatientDocument()
  const [type, setType] = useState<DocumentType>()
  const [center, setCenter] = useState('')
  const [date, setDate] = useState('')
  const [fileName, setFileName] = useState('')
  const [note, setNote] = useState('')
  return (
    <StepForm
      send={text.material.send}
      pending={add.isPending}
      error={add.error}
      onCancel={onCancel}
      onSend={() => {
        if (!type) return
        add.mutate({ type, center, test_date: date, file_name: fileName, note }, { onSuccess: onSent })
      }}
      steps={[
        {
          title: text.material.steps.type,
          problem: type ? null : text.material.missingType,
          content: (
            <Choices
              name="document-type"
              label={text.material.steps.type}
              options={TYPES}
              labels={text.material.type}
              value={type}
              onChange={setType}
            />
          ),
        },
        {
          title: text.material.steps.origin,
          problem: !center.trim() || !date ? text.material.missingOrigin : date > today ? text.material.future : null,
          content: (
            <>
              <TextField label={text.material.center} help={text.material.centerExample} maxLength={80} value={center} onChange={setCenter} />
              <TextField label={text.material.date} type="date" max={today} value={date} onChange={setDate} />
            </>
          ),
        },
        {
          title: text.material.steps.file,
          problem: fileName ? null : text.material.missingFile,
          content: (
            <>
              <FilePicker name={fileName} onChange={setFileName} />
              <p className="text-ink-soft">{text.material.fileExample}</p>
              <label className="block">
                <span className="font-semibold">{text.material.note}</span>{' '}
                <span className="text-ink-soft">{text.diary.optional}</span>
                <Textarea
                  className="mt-2 min-h-24 px-4 py-3 text-portal"
                  maxLength={NOTE_MAX}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                />
              </label>
            </>
          ),
        },
        {
          title: text.material.steps.summary,
          problem: null,
          content: type && (
            <div className="rounded-control bg-page px-4 py-3">
              <p className="font-semibold">{text.material.type[type]}</p>
              <p>{date && text.material.from(center, date)}</p>
              <p>{fileName}</p>
              {note.trim() && <p className="mt-2 whitespace-pre-line">{note.trim()}</p>}
            </div>
          ),
        },
      ]}
    />
  )
}

/** Només se'n llegeix el nom: el contingut no s'obre ni s'envia. */
const FilePicker = ({ name, onChange }: { name: string; onChange: (name: string) => void }) => (
  <div>
    <label className="flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-control border-2 border-dashed border-brand-action px-5 py-4 text-center font-semibold text-brand-action has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-action">
      <input
        type="file"
        accept="application/pdf,image/*"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) onChange(file.name)
        }}
      />
      <FileUp className="size-6 shrink-0" aria-hidden />
      {name ? text.material.otherFile : text.material.file}
    </label>
    <p role="status" className="mt-2 empty:hidden">
      {name && <>{text.material.chosen} <strong className="font-semibold">{name}</strong></>}
    </p>
  </div>
)

function ActiveMedication() {
  const medication = useMedication()
  return (
    <section aria-labelledby="recepta" className="mt-10">
      <h2 id="recepta" className="text-portal-lead font-semibold">{text.material.medication}</h2>
      <p className="mt-1 text-ink-soft">{text.material.medicationNote}</p>
      <PortalQuery query={medication}>{(items) => <MedicationList items={items} />}</PortalQuery>
    </section>
  )
}

export const MedicationList = ({ items }: { items: readonly Medication[] }) => (
  <ul className="mt-3 flex flex-col gap-3">
    {items.map((item) => (
      <li key={item.id} className="flex gap-4 rounded-panel bg-brand-soft px-5 py-4">
        <Pill className="mt-0.5 size-6 shrink-0 text-brand-action" aria-hidden />
        <div className="min-w-0">
          <h3 className="text-portal-lead font-semibold">{item.name}</h3>
          <p className="font-semibold">{item.dose}</p>
          <p>{item.when}</p>
          <p className="mt-1 text-ink-soft">{text.material.since(item.since, item.by)}</p>
        </div>
      </li>
    ))}
  </ul>
)
