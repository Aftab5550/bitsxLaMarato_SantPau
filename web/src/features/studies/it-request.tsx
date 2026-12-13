import { Send, Wrench } from 'lucide-react'
import { useState } from 'react'
import type { StudySummary } from '@/api/contract'
import { useSession } from '@/app/session'
import { Field } from '@/components/field'
import { StatusTag } from '@/components/status-tag'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { Input, Select, Textarea } from '@/components/ui/input'
import { formatDayTime } from '@/lib/dates'
import { createStore, useStore } from '@/lib/demo-store'

interface Request {
  study: string
  kind: string
  process: string
  detail: string
  by: string
  at: string
}

const KINDS = ['Afegir un procés nou', 'Eliminar un procés actual', 'Modificar un procés actual', 'Altres canvis a la plataforma']

/** Avisos a l'equip informàtic per canviar la plataforma. */
export const itRequests = createStore<Request[]>([])

/** Botó de cada assaig per avisar l'informàtic. */
export function ItRequestButton({ study }: { study: StudySummary }) {
  const { user, now } = useSession()
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState(KINDS[0]!)
  const [process, setProcess] = useState('')
  const [detail, setDetail] = useState('')
  const [tried, setTried] = useState(false)
  const all = useStore(itRequests)
  const sent = all.filter((item) => item.study === study.id).length
  return (
    <>
      <Button
        variant="secondary"
        className="h-7 gap-1 px-2 text-small"
        onClick={(event) => {
          event.stopPropagation()
          setOpen(true)
        }}
        title="Enviar un avís a l’informàtic per canviar la plataforma"
      >
        <Wrench className="size-3.5" aria-hidden />
        Avisar l’informàtic{sent > 0 ? ` (${sent})` : ''}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent onClick={(event) => event.stopPropagation()}>
          <DialogTitle>Avís a l’informàtic · {study.name}</DialogTitle>
          <DialogDescription>
            Indiqueu si l’assaig té un procés nou o si cal eliminar-ne o canviar-ne un, perquè es modifiqui la plataforma.
          </DialogDescription>
          <form
            className="mt-4 space-y-3"
            onSubmit={(event) => {
              event.preventDefault()
              setTried(true)
              if (!process.trim()) return
              itRequests.set((current) => [
                ...current,
                { study: study.id, kind, process: process.trim(), detail: detail.trim(), by: user.display_name, at: now },
              ])
              setProcess('')
              setDetail('')
              setTried(false)
              setOpen(false)
            }}
          >
            <Field label="Tipus de canvi">
              {(props) => (
                <Select {...props} value={kind} onChange={(event) => setKind(event.target.value)}>
                  {KINDS.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Procés o prova" error={tried && !process.trim() ? 'Escriviu quin procés és.' : null}>
              {(props) => (
                <Input {...props} value={process} onChange={(event) => setProcess(event.target.value)} placeholder="Per exemple: nova analítica a la setmana 8" />
              )}
            </Field>
            <Field label="Detall per a l’informàtic">
              {(props) => <Textarea {...props} rows={3} value={detail} onChange={(event) => setDetail(event.target.value)} />}
            </Field>
            {all.some((item) => item.study === study.id) && (
              <div>
                <p className="mb-1 text-small font-semibold">Avisos enviats d’aquest assaig</p>
                <ul className="max-h-32 divide-y divide-line overflow-y-auto rounded-control border border-line text-small">
                  {all
                    .filter((item) => item.study === study.id)
                    .toReversed()
                    .map((item, index) => (
                      <li key={index} className="flex items-center gap-2 px-2.5 py-1.5">
                        <StatusTag tone="info">Enviat</StatusTag>
                        <span className="min-w-0 flex-1 truncate">
                          {item.kind}: {item.process}
                        </span>
                        <span className="shrink-0 text-ink-soft">{formatDayTime(item.at)}</span>
                      </li>
                    ))}
                </ul>
              </div>
            )}
            <DialogFooter>
              <Button variant="secondary" onClick={() => setOpen(false)}>
                Cancel·lar
              </Button>
              <Button type="submit" className="gap-1.5">
                <Send className="size-4" aria-hidden />
                Enviar l’avís
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
