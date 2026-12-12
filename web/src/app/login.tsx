import { useNavigate } from 'react-router'
import { useLogin } from '@/api/session'
import { Logo } from '@/components/logo'
import { ca } from '@/i18n/ca'
import { DEMO_USERS } from './demo-users'
import { homeFor } from './navigation'

export function Login() {
  const navigate = useNavigate()
  const login = useLogin()
  const enter = (id: string) =>
    login.mutate(id, { onSuccess: (session) => void navigate(homeFor(session.user), { replace: true }) })
  return (
    <div className="grid min-h-screen place-items-center bg-page p-8">
      <title>{ca.app.name}</title>
      <main className="w-full max-w-xl rounded-panel border border-line bg-surface p-8">
        <Logo />
        <h1 className="mt-8 text-screen">{ca.login.title}</h1>
        <p className="mt-1 text-ink-soft">{ca.login.intro}</p>
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {DEMO_USERS.map((user) => (
            <li key={user.id}>
              <button
                type="button"
                disabled={login.isPending}
                onClick={() => enter(user.id)}
                className="w-full px-3 py-3 text-left hover:bg-brand-soft disabled:text-ink-soft"
              >
                <span className="block text-item">{user.name}</span>
                <span className="block text-small text-ink-soft">{user.detail}</span>
              </button>
            </li>
          ))}
        </ul>
        {login.isError && (
          <p role="alert" className="mt-3 text-small text-critical">
            {ca.login.failed}
          </p>
        )}
      </main>
    </div>
  )
}
