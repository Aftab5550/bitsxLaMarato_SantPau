import { useNavigate } from 'react-router'
import { useLogin } from '@/api/session'
import { Logo } from '@/components/logo'
import { ca } from '@/i18n/ca'
import { DEMO_USERS } from './demo-users'
import { homeFor } from './navigation'

/** Ocupa tota la finestra: a l'esquerra, què és; a la dreta, els rols. */
export function Login() {
  const navigate = useNavigate()
  const login = useLogin()
  const enter = (id: string) =>
    login.mutate(id, { onSuccess: (session) => void navigate(homeFor(session.user), { replace: true }) })
  return (
    <main className="grid min-h-screen grid-cols-[2fr_3fr]">
      <title>{ca.app.name}</title>
      <div className="flex flex-col border-r border-line bg-brand-soft p-12">
        <Logo />
        <div className="my-auto py-10">
          <h1 className="max-w-md text-[40px] leading-12 font-semibold text-balance">{ca.login.title}</h1>
          <p className="mt-4 max-w-md text-section font-normal text-ink-soft">{ca.login.intro}</p>
          {login.isError && (
            <p role="alert" className="mt-6 text-item text-critical">
              {ca.login.failed}
            </p>
          )}
        </div>
      </div>
      <ul className="flex flex-col divide-y divide-line">
        {DEMO_USERS.map((user) => (
          <li key={user.id} className="flex flex-1">
            <button
              type="button"
              disabled={login.isPending}
              onClick={() => enter(user.id)}
              className="w-full px-14 py-6 text-left -outline-offset-4 hover:bg-page disabled:text-ink-soft"
            >
              <span className="block text-screen">{user.name}</span>
              <span className="mt-1 block text-section font-normal text-ink-soft">{user.detail}</span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  )
}
