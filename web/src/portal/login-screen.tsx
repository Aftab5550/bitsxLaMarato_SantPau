import { useId, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { IS_DEMO } from '@/api/demo'
import { Logo } from '@/components/logo'
import { usePortalLogin, useSmsCode } from './api'
import { BigButton, ColorsButton, SendError } from './components'
import { TextField } from './form'
import { text } from './text'

/** Accessos ràpids de la demo. La contrasenya és la de les dades simulades i no obre res real. */
const DEMO_PASSWORD = 'demo-2027'
const DEMO_ACCOUNTS = [
  { code: 'P001', label: 'P001' },
  { code: 'FAM01', label: 'Filla de P001' },
  { code: 'P002', label: text.login.other },
]

const field = 'mt-1 min-h-14 w-full rounded-control border border-field bg-surface px-4 text-portal'

export function LoginScreen() {
  const navigate = useNavigate()
  const login = usePortalLogin()
  const id = useId()
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [bySms, setBySms] = useState(false)
  const enter = (body: { code: string; password: string }) =>
    login.mutate(body, { onSuccess: () => void navigate('/pacient', { replace: true }) })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!login.isPending) enter({ code, password })
  }
  return (
    <main className="mx-auto flex max-w-120 flex-col gap-6 px-4 py-6 text-portal">
      <title>{`${text.login.title} | ${text.app}`}</title>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="[&_.text-item]:text-portal [&_.text-small]:text-portal-tab">
          <Logo />
        </div>
        <ColorsButton />
      </div>
      <div>
        <h1 className="text-portal-date font-semibold">{text.login.title}</h1>
        <p className="mt-1">{text.login.intro}</p>
      </div>
      {bySms ? (
        <SmsLogin pending={login.isPending} error={login.error} onEnter={enter} />
      ) : (
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div>
          <label htmlFor={`${id}-code`} className="font-semibold">
            {text.login.code}
          </label>
          <input
            id={`${id}-code`}
            value={code}
            onChange={(event) => setCode(event.target.value)}
            autoComplete="username"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            aria-describedby={`${id}-help`}
            className={field}
          />
          <p id={`${id}-help`} className="mt-1 text-ink-soft">
            {text.login.codeHelp}
          </p>
        </div>
        <div>
          <label htmlFor={`${id}-password`} className="font-semibold">
            {text.login.password}
          </label>
          <input
            id={`${id}-password`}
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            className={field}
          />
        </div>
        <SendError error={login.error} />
        <BigButton type="submit" disabled={login.isPending}>
          {text.login.submit}
        </BigButton>
      </form>
      )}
      <BigButton
        variant="quiet"
        onClick={() => {
          login.reset()
          setBySms(!bySms)
        }}
      >
        {bySms ? text.login.smsBack : text.login.sms}
      </BigButton>
      {IS_DEMO && (
        <section className="border-t border-line pt-5">
          <h2 className="font-semibold">{text.login.quick}</h2>
          <div className="mt-3 flex flex-col gap-3">
            {DEMO_ACCOUNTS.map((account) => (
              <BigButton
                key={account.code}
                variant="secondary"
                disabled={login.isPending}
                onClick={() => enter({ code: account.code, password: DEMO_PASSWORD })}
              >
                {account.label}
              </BigButton>
            ))}
          </div>
        </section>
      )}
      <p className="text-ink-soft">{text.login.synthetic}</p>
    </main>
  )
}

interface SmsLoginProps {
  pending: boolean
  error: unknown
  onEnter: (body: { code: string; password: string }) => void
}

/** Simulat: el codi que arribaria per SMS es veu a la mateixa pantalla. */
function SmsLogin({ pending, error, onEnter }: SmsLoginProps) {
  const sms = useSmsCode()
  const [code, setCode] = useState('')
  const [received, setReceived] = useState('')
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (pending || sms.isPending) return
        if (sms.data) onEnter({ code, password: received.trim() })
        else sms.mutate(code)
      }}
    >
      <TextField
        label={text.login.code}
        help={text.login.codeHelp}
        autoComplete="username"
        autoCapitalize="characters"
        value={code}
        onChange={(value) => {
          setCode(value)
          sms.reset()
        }}
      />
      {sms.data && (
        <>
          <div role="status" className="rounded-control bg-page px-4 py-3">
            <p className="font-semibold">{text.login.smsExample}</p>
            <p className="mt-1">{text.login.smsMessage(sms.data.example_code)}</p>
          </div>
          <TextField label={text.login.smsCode} inputMode="numeric" autoComplete="one-time-code" value={received} onChange={setReceived} />
        </>
      )}
      <SendError error={sms.error ?? error} />
      <BigButton type="submit" disabled={pending || sms.isPending}>
        {sms.data ? text.login.submit : text.login.smsAsk}
      </BigButton>
    </form>
  )
}
