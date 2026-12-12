import { Check, FileText } from 'lucide-react'
import { useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import type { StudyImportPreview } from '@/api/contract'
import { useImportStudy, useSaveDraft, useStudies, useStudyImport } from '@/api/studies'
import { useFocusOnChange } from '@/app/focus'
import { ActionError, ErrorState, LoadingState } from '@/components/data-states'
import { Screen, ScreenTitle } from '@/components/screen'
import { StatusTag } from '@/components/status-tag'
import { Button, buttonVariants } from '@/components/ui/button'
import { ca } from '@/i18n/ca'
import { cn } from '@/lib/utils'
import { ActivateDialog } from './activate-dialog'
import { SharedResources } from './shared-resources'
import { RequestScreen } from './request-screen'
import { SoaTable } from './soa-table'

const text = ca.studyImport
const BACK = { to: '/estudis', label: ca.studies.title }

/** Sense fitxer, una petició. Amb ?fitxer= es puja el JSON de l'estudi, i amb ?estudi= es continua una revisió ja pujada. */
export function ImportScreen() {
  const [params] = useSearchParams()
  if (!params.get('estudi') && !params.has('fitxer')) return <RequestScreen />
  return <ImportFlow />
}

function ImportFlow() {
  const [params, setParams] = useSearchParams()
  const studyId = params.get('estudi') ?? undefined
  const saved = useStudyImport(studyId)
  const [uploaded, setUploaded] = useState<StudyImportPreview>()
  const preview = uploaded ?? (studyId ? saved.data : undefined)

  const restart = () => {
    setUploaded(undefined)
    setParams({ fitxer: '' }, { replace: true })
  }

  useFocusOnChange(preview?.import_id)

  if (preview) return <Review key={preview.import_id} preview={preview} onRestart={restart} />
  return (
    <Screen name={text.title}>
      <ScreenTitle back={BACK} className="mb-5">
        {text.title}
      </ScreenTitle>
      {studyId === undefined ? (
        <>
          <Steps current={0} />
          <Upload onUploaded={setUploaded} />
        </>
      ) : saved.isError ? (
        <ErrorState error={saved.error} onRetry={() => void saved.refetch()} />
      ) : (
        <LoadingState rows={6} />
      )}
    </Screen>
  )
}

function Steps({ current }: { current: number }) {
  return (
    <ol aria-label={text.stepsLabel} className="mb-5 flex items-center gap-2.5">
      {text.steps.map((step, index) => (
        <li key={step} aria-current={index === current ? 'step' : undefined} className="flex items-center gap-2.5">
          {index > 0 && <span aria-hidden className="h-px w-12 bg-line-strong" />}
          <span
            aria-hidden
            className={cn(
              'grid size-6.5 place-items-center rounded-full border text-small font-semibold',
              index < current && 'border-brand-action bg-brand-action text-white',
              index === current && 'border-brand-action bg-brand-soft text-brand-strong',
              index > current && 'border-line-strong text-ink-soft',
            )}
          >
            {index < current ? <Check className="size-4" /> : index + 1}
          </span>
          <span className={cn('text-item', index === current && 'text-brand-action', index > current && 'text-ink-soft')}>
            {step}
            {index < current && <span className="sr-only">, {text.done}</span>}
          </span>
        </li>
      ))}
    </ol>
  )
}

function Upload({ onUploaded }: { onUploaded: (preview: StudyImportPreview) => void }) {
  const upload = useImportStudy()
  const [notJson, setNotJson] = useState<string>()
  const input = useRef<HTMLInputElement>(null)

  const read = async (file: File) => {
    upload.reset()
    setNotJson(undefined)
    let body: unknown
    try {
      body = JSON.parse(await file.text())
    } catch {
      setNotJson(file.name)
      return
    }
    // El contracte envia només el JSON: el nom del fitxer el sap la web. Els errors es mostren amb `upload.error`.
    await upload.mutateAsync(body).then(
      (preview) => onUploaded({ ...preview, file_name: file.name }),
      () => undefined,
    )
  }

  return (
    <section className="max-w-200 rounded-panel border border-line bg-page p-6">
      <h2 className="text-section">{text.uploadTitle}</h2>
      <p className="mt-2 max-w-prose text-ink-soft">{text.uploadDetail}</p>
      <div className="mt-5 flex items-center gap-2">
        <Button disabled={upload.isPending} onClick={() => input.current?.click()}>
          {upload.isPending ? text.reading : text.choose}
        </Button>
        {/* Amagat: s'obre amb el botó, que sí que rep el focus. */}
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0]
            // Buidat, es pot tornar a triar el mateix fitxer un cop corregit.
            event.target.value = ''
            if (file) void read(file)
          }}
        />
        <a href="/memo-pilot-01.json" download className={buttonVariants({ variant: 'quiet' })}>
          {text.sample}
        </a>
      </div>
      <div className="mt-3 empty:hidden">
        {notJson && (
          <p role="alert" className="text-small text-critical">
            {text.notJson(notJson)}
          </p>
        )}
        <ActionError error={upload.error} />
      </div>
    </section>
  )
}

function Review({ preview, onRestart }: { preview: StudyImportPreview; onRestart: () => void }) {
  const { study, errors } = preview
  const navigate = useNavigate()
  const draft = useSaveDraft(preview.import_id)
  const active = (useStudies().data ?? []).filter((item) => item.status === 'active' && !item.example).map((item) => item.name)
  const valid = errors.length === 0
  const title = study.name ? text.titleOf(study.name) : text.title
  const finish = (message: string) =>
    void navigate(`/estudis?estudi=${encodeURIComponent(study.id)}`, { state: { message } })
  const saveDraft = () =>
    // Els errors es mostren amb `draft.error`.
    void draft.mutateAsync().then(
      () => finish(ca.studies.saved(study.name)),
      () => undefined,
    )

  return (
    <Screen
      name={title}
      panelWidth={360}
      panelLabel={text.shared}
      panel={valid && <SharedResources preview={preview} activeStudies={active} />}
      footer={
        valid && (
          <div className="flex items-center justify-between gap-6">
            <div>
              {active.length > 0 && <p className="text-ink-soft">{text.unchanged(active)}</p>}
              <ActionError error={draft.error} />
            </div>
            <div className="flex shrink-0 gap-3.5">
              <Button variant="secondary" disabled={draft.isPending} onClick={saveDraft}>
                {text.saveDraft}
              </Button>
              <ActivateDialog preview={preview} onActivated={finish} />
            </div>
          </div>
        )
      }
    >
      <ScreenTitle back={BACK} className="mb-5">
        {title}
      </ScreenTitle>
      <Steps current={1} />
      <div className={cn('flex items-center gap-3 rounded-control px-4 py-3', valid ? 'bg-brand-soft' : 'bg-critical-bg')}>
        <FileText aria-hidden className={cn('size-4.5 shrink-0', valid ? 'text-brand-action' : 'text-critical')} />
        <div className="min-w-0 flex-1">
          <p className="text-item break-words">{text.file(preview.file_name, study.version)}</p>
          <p className="text-small text-ink-soft">
            {valid
              ? text.correct(study.visits.length, study.activities.length, study.participants)
              : text.errorsDetail}
          </p>
        </div>
        <Button variant="quiet" onClick={onRestart}>
          {text.change}
        </Button>
      </div>
      {valid ? (
        <>
          <h2 className="mt-5 mb-2 text-section">{text.visits}</h2>
          <SoaTable study={study} label={text.visits} />
          <h2 className="mt-5 text-section">{text.rules}</h2>
          <ul className="mt-2 flex flex-col gap-1.5">
            {study.rules.map((rule) => (
              <li key={rule.id}>{rule.description}</li>
            ))}
          </ul>
        </>
      ) : (
        <section role="alert" className="mt-5">
          <StatusTag tone="critical">{text.errors(errors.length)}</StatusTag>
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {errors.map((error, index) => (
              <li key={index} className="grid grid-cols-[240px_minmax(0,1fr)] gap-4 py-2.5">
                <code className="text-small break-words">{error.path}</code>
                {error.message}
              </li>
            ))}
          </ul>
        </section>
      )}
    </Screen>
  )
}
