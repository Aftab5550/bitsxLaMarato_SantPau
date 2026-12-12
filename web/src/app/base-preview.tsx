/** Mostra dels components compartits per comparar-los amb les captures. Ruta /base, només en desenvolupament. */
import { useState, type ReactNode } from 'react'
import { AppointmentBlock, type AppointmentTone } from '@/components/appointment-block'
import { CapacitySlot } from '@/components/capacity-slot'
import { EmptyState, ErrorState, LoadingState } from '@/components/data-states'
import { DetailList } from '@/components/detail-list'
import { Field } from '@/components/field'
import { Screen, ScreenTitle } from '@/components/screen'
import { StatusTag, type Tone } from '@/components/status-tag'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog'
import { Input, Textarea } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

const COLORS = [
  ['bg-surface', 'bg-page', 'bg-unavailable', 'bg-line', 'bg-line-strong'],
  ['bg-brand', 'bg-brand-action', 'bg-brand-strong', 'bg-brand-soft', 'bg-ink', 'bg-ink-soft'],
  [
    'bg-critical', 'bg-critical-bg', 'bg-warning', 'bg-warning-bg',
    'bg-info', 'bg-info-bg', 'bg-pending', 'bg-pending-bg',
  ],
]
const SAMPLE = 'RM 1 avariada de 9.00 a 13.00'
const TAGS: [Tone, string][] = [
  ['critical', 'Crític'], ['preventive', 'Preventiu'], ['info', 'Informatiu'],
  ['pending', 'Pendent'], ['confirmed', 'Confirmat'], ['neutral', 'Neutre'],
]
const BLOCKS: [AppointmentTone, string][] = [
  ['scheduled', 'Programada'], ['confirmed', 'Confirmada'], ['conflict', 'En conflicte'],
  ['proposed', 'Proposta'], ['done', 'Feta'],
]

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-section">{title}</h2>
      {children}
    </section>
  )
}

export function BasePreview() {
  const [view, setView] = useState<'dia' | 'setmana'>('dia')
  const [selected, setSelected] = useState<string | null>(null)
  return (
    <Screen
      name="Base visual"
      panelLabel="Panell de mostra"
      panel={
        <>
          <StatusTag tone="critical">En conflicte</StatusTag>
          <h2 className="mt-2 mb-4 text-section">P001, ressonància</h2>
          <DetailList
            items={[
              { label: 'Programat', value: 'Dt. 2 de febrer, de 9.00 a 9.50' },
              { label: 'On', value: 'Sala RM, edifici B' },
            ]}
          />
          <div className="mt-6 flex flex-col gap-2">
            <Button>Triar alternativa</Button>
            <Button variant="secondary">Moure a mà</Button>
          </div>
        </>
      }
      footer={
        <div className="flex items-end gap-4">
          <div className="flex-1">
            <Field label="Motiu del canvi, obligatori">{(field) => <Input {...field} />}</Field>
          </div>
          <Button variant="danger">Rebutjar totes</Button>
          <Button>Aprovar i avisar 3 participants</Button>
        </div>
      }
    >
      <ScreenTitle detail="Mostra de components. Només en desenvolupament." actions={<Button>Importar estudi</Button>}>
        Base visual
      </ScreenTitle>

      <Section title="Colors">
        {COLORS.map((row) => (
          <div key={row[0]} className="mb-3 flex gap-3">
            {row.map((color) => (
              <div key={color} className="w-22">
                <div className={`h-9 rounded-control border border-line ${color}`} />
                <p className="text-small text-ink-soft">{color.slice(3)}</p>
              </div>
            ))}
          </div>
        ))}
      </Section>

      <Section title="Tipografia">
        <p className="text-screen">Pantalla, 26 px: {SAMPLE}</p>
        <p className="text-section">Secció, 18 px: {SAMPLE}</p>
        <p className="text-item">Element, 15 px: {SAMPLE}</p>
        <p>Normal, 15 px: {SAMPLE}</p>
        <p className="text-small">Petit, 13 px: {SAMPLE}</p>
        <p className="text-small font-semibold">Petit fort, 13 px: {SAMPLE}</p>
        <p className="text-mini">Mini, 12 px: {SAMPLE}</p>
      </Section>

      <Section title="Botons i etiquetes">
        <div className="mb-3 flex gap-3">
          <Button>Triar alternativa</Button>
          <Button variant="secondary">Buscar opcions</Button>
          <Button variant="quiet">Obrir capacitat</Button>
          <Button variant="danger">Rebutjar totes</Button>
          <Button disabled>Validar la visita</Button>
        </div>
        <div className="flex gap-3">
          {TAGS.map(([tone, label]) => (
            <StatusTag key={tone} tone={tone}>{label}</StatusTag>
          ))}
        </div>
      </Section>

      <Section title="Cites i forats de capacitat">
        <div className="mb-3 flex gap-3">
          {BLOCKS.map(([tone, label]) => (
            <AppointmentBlock
              key={tone}
              tone={tone}
              title="P001"
              detail={`9.00 ${label}`}
              description={`P001, 9.00, ${label}`}
              selected={selected === tone}
              onClick={() => setSelected(tone)}
              className="w-32"
            />
          ))}
        </div>
        <div className="grid w-96 grid-cols-3 gap-3">
          <CapacitySlot state="used" label="P001" />
          <CapacitySlot state="risk" label="P002" />
          <CapacitySlot state="free" />
        </div>
      </Section>

      <Section title="Controls">
        <div className="mb-4 flex items-center gap-6">
          <Segmented
            label="Vista"
            value={view}
            onChange={setView}
            options={[{ value: 'dia', label: 'Dia' }, { value: 'setmana', label: 'Setmana' }]}
          />
          <label className="flex items-center gap-2"><Checkbox defaultChecked /> Revisat</label>
          <label className="flex items-center gap-2"><Checkbox /> Sense revisar</label>
          <Dialog>
            <DialogTrigger asChild><Button variant="secondary">Obrir un diàleg</Button></DialogTrigger>
            <DialogContent>
              <DialogTitle>Rebutjar les alternatives</DialogTitle>
              <DialogDescription>L’agenda no canviarà.</DialogDescription>
              <DialogFooter>
                <DialogClose asChild><Button variant="secondary">Tornar</Button></DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
        <Field label="Observacions" error="Cal escriure el motiu.">{(field) => <Textarea {...field} />}</Field>
      </Section>

      <Section title="Pestanyes i taula">
        <Tabs defaultValue="canvis">
          <TabsList>
            <TabsTrigger value="canvis">Canvis</TabsTrigger>
            <TabsTrigger value="accessos">Accessos</TabsTrigger>
          </TabsList>
          <TabsContent value="canvis">
            <Table>
              <TableHeader>
                <TableRow><TableHead>Codi</TableHead><TableHead>Propera cita</TableHead><TableHead>Situació</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell className="text-item">P001</TableCell>
                  <TableCell className="text-small">Dt. 2, 9.00, ressonància</TableCell>
                  <TableCell><StatusTag tone="critical">Cita afectada</StatusTag></TableCell>
                </TableRow>
                <TableRow aria-selected>
                  <TableCell className="text-item">P005</TableCell>
                  <TableCell className="text-small">Dj. 4, 8.00, consentiment</TableCell>
                  <TableCell><StatusTag tone="info">Programada</StatusTag></TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </TabsContent>
          <TabsContent value="accessos"><EmptyState title="Encara no hi ha accessos" /></TabsContent>
        </Tabs>
      </Section>

      <Section title="Càrrega, buit i error">
        <div className="grid grid-cols-3 gap-4">
          <LoadingState rows={3} />
          <EmptyState title="No hi ha res pendent de decidir" detail="La propera visita és dt. 2, 8.00." />
          <ErrorState error={null} onRetry={() => undefined} />
        </div>
      </Section>
    </Screen>
  )
}
