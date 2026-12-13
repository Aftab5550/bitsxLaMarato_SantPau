import { Palette } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { IS_DEMO } from '@/api/demo'
import { useAddNoSolution, useLogin, useResetDemo } from '@/api/session'
import { recordEntry } from '@/lib/access-log'
import { resetStores } from '@/lib/demo-store'
import { Field } from '@/components/field'
import { Logo } from '@/components/logo'
import { PaletteMenu } from '@/components/palette-menu'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { ca } from '@/i18n/ca'
import { DEMO_USERS, PERSON_OF } from './demo-users'
import { homeFor } from './navigation'

/** Ocupa tota la finestra: a l'esquerra, què és; a la dreta, els rols. */
export function Login() {
  const navigate = useNavigate()
  const login = useLogin()
  const [picked, setPicked] = useState<(typeof DEMO_USERS)[number]>()
  const enter = (id: string, email: string) =>
    login.mutate(id, {
      onSuccess: (session) => {
        recordEntry(PERSON_OF[session.user.id] ?? session.user.display_name, session.user.display_name, email, session.user.logged_in_at)
        void navigate(homeFor(session.user), { replace: true })
      },
    })
  return (
    <main className="grid min-h-screen grid-cols-[2fr_3fr]">
      <title>{ca.app.name}</title>
      <div className="flex flex-col border-r border-line bg-brand-soft p-12">
        <div className="flex items-center justify-between gap-4">
          <Logo />
          <PaletteMenu>
            <Button variant="secondary" className="gap-1.5">
              <Palette className="size-4" aria-hidden />
              Colors
            </Button>
          </PaletteMenu>
        </div>
        <div className="my-auto py-10">
          <h1 className="max-w-md text-[40px] leading-12 font-semibold text-balance">{ca.login.title}</h1>
          <p className="mt-4 max-w-md text-section font-normal text-ink-soft">{ca.login.intro}</p>
          {login.isError && (
            <p role="alert" className="mt-6 text-item text-critical">
              {ca.login.failed}
            </p>
          )}
        </div>
        <img
          src={`${import.meta.env.BASE_URL}logo-sant-pau.jpg`}
          alt="Hospital de la Santa Creu i Sant Pau"
          className="w-72 max-w-full mix-blend-multiply"
        />
        {IS_DEMO && <DemoTools />}
      </div>
      <ul className="flex flex-col divide-y divide-line">
        {DEMO_USERS.map((user) => (
          <li key={user.id} className="flex flex-1">
            <button
              type="button"
              disabled={login.isPending}
              onClick={() => setPicked(user)}
              className="w-full px-14 py-6 text-left -outline-offset-4 hover:bg-page disabled:text-ink-soft"
            >
              <span className="block text-screen">{user.name}</span>
              <span className="mt-1 block text-section font-normal text-ink-soft">{user.detail}</span>
            </button>
          </li>
        ))}
      </ul>
      {picked && (
        <AccessDialog
          name={picked.name}
          pending={login.isPending}
          onClose={() => setPicked(undefined)}
          onDone={(email) => enter(picked.id, email)}
        />
      )}
    </main>
  )
}

/** Per preparar la demo: tornar les dades al principi, per a tots els aparells, i afegir el cas sense solució. */
function DemoTools() {
  const reset = useResetDemo()
  const noSolution = useAddNoSolution()
  const [sure, setSure] = useState(false)
  if (reset.isSuccess || noSolution.isSuccess) {
    return (
      <p role="status" className="mt-6 text-small text-ink-soft">
        {reset.isSuccess ? ca.demo.resetDone : ca.demo.noSolutionDone}{' '}
        <button
          type="button"
          onClick={() => {
            reset.reset()
            noSolution.reset()
            setSure(false)
          }}
          className="underline underline-offset-2 hover:text-ink"
        >
          {ca.demo.more}
        </button>
      </p>
    )
  }
  return (
    <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-small text-ink-soft">
      <button
        type="button"
        disabled={reset.isPending}
        onClick={() => (sure ? reset.mutate(undefined, { onSuccess: () => resetStores() }) : setSure(true))}
        className="underline underline-offset-2 hover:text-ink"
      >
        {sure ? ca.demo.resetSure : ca.demo.reset}
      </button>
      <button
        type="button"
        disabled={noSolution.isPending}
        onClick={() => noSolution.mutate()}
        className="underline underline-offset-2 hover:text-ink"
      >
        {ca.demo.noSolution}
      </button>
      {(reset.isError || noSolution.isError) && <span role="alert" className="text-critical">{ca.demo.failed}</span>}
    </div>
  )
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Accés simulat: correu, contrasenya i codi MFA. No es comprova res de veritat. */
function AccessDialog({ name, pending, onClose, onDone }: {
  name: string
  pending: boolean
  onClose: () => void
  onDone: (email: string) => void
}) {
  const [step, setStep] = useState<'credentials' | 'mfa'>('credentials')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')

  const credentials = () => {
    if (!EMAIL.test(email)) return setError('Escriu un correu electrònic vàlid, per exemple nom@hospital.cat.')
    if (password.length < 8) return setError('La contrasenya ha de tenir almenys 8 caràcters.')
    setError('')
    setStep('mfa')
  }
  const mfa = () => {
    if (!/^\d{6}$/.test(code)) return setError('El codi ha de tenir 6 xifres.')
    setError('')
    onDone(email)
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogTitle>Accedir com a {name}</DialogTitle>
        <DialogDescription>
          {step === 'credentials'
            ? 'Identifica’t amb el teu correu i la contrasenya.'
            : 'Verificació en dos passos: escriu el codi de 6 xifres de la teva aplicació d’autenticació.'}
        </DialogDescription>
        <p className="mt-2 rounded-control bg-pending-bg px-3 py-2 text-small">
          Accés simulat per a la demostració: no es comprova res de veritat. Serveix qualsevol correu amb format vàlid, una
          contrasenya de 8 caràcters o més i qualsevol codi de 6 xifres.
        </p>
        <form
          noValidate
          className="mt-4 grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (step === 'credentials') credentials()
            else mfa()
          }}
        >
          {step === 'credentials' ? (
            <>
              <Field label="Correu electrònic">
                {(props) => (
                  <Input {...props} type="email" autoComplete="off" autoFocus placeholder="nom@hospital.cat" value={email} onChange={(event) => setEmail(event.target.value)} />
                )}
              </Field>
              <Field label="Contrasenya">
                {(props) => (
                  <Input {...props} type="password" autoComplete="off" value={password} onChange={(event) => setPassword(event.target.value)} />
                )}
              </Field>
            </>
          ) : (
            <Field label="Codi MFA (6 xifres)">
              {(props) => (
                <Input
                  {...props}
                  inputMode="numeric"
                  autoComplete="off"
                  autoFocus
                  maxLength={6}
                  placeholder="000000"
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
                />
              )}
            </Field>
          )}
          {error && (
            <p role="alert" className="text-small text-critical">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button variant="secondary" onClick={step === 'mfa' ? () => { setStep('credentials'); setError('') } : onClose}>
              {step === 'mfa' ? 'Enrere' : 'Cancel·lar'}
            </Button>
            <Button type="submit" disabled={pending}>
              {step === 'credentials' ? 'Continuar' : 'Verificar i entrar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
