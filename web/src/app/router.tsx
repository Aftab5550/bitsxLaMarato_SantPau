import type { ReactNode } from 'react'
import { createBrowserRouter, type RouteObject } from 'react-router'
import { AgendaScreen } from '@/features/agenda/agenda-screen'
import { AuditScreen } from '@/features/audit/audit-screen'
import { CapacityScreen } from '@/features/capacity/capacity-screen'
import { ControlScreen } from '@/features/control/control-screen'
import { IncidentListScreen } from '@/features/incidents/incident-list-screen'
import { IncidentScreen } from '@/features/incidents/incident-screen'
import { ImportScreen } from '@/features/studies/import-screen'
import { StudiesScreen } from '@/features/studies/studies-screen'
import { ca } from '@/i18n/ca'
import { Crash, Home, NotFound, RequireView } from './guards'
import { Layout } from './layout'
import { Login } from './login'
import { PendingScreen } from './pending-screen'
import type { Action, View } from './permissions'

const screen = (path: string, view: View, element: ReactNode, action?: Action): RouteObject => ({
  path,
  element: (
    <RequireView view={view} action={action}>
      {element}
    </RequireView>
  ),
})

/** Pantalles de les fases següents. Cada una se substitueix pel seu component de `features/`. */
const pending = (path: string, view: View, title: string, detail: string) =>
  screen(path, view, <PendingScreen title={title} detail={detail} />)

export const routes: RouteObject[] = [
  {
    errorElement: <Crash />,
    // Només mentre es descarrega una ruta diferida en obrir la web.
    hydrateFallbackElement: <></>,
    children: [
      { path: '/entrar', element: <Login /> },
      {
        element: <Layout />,
        children: [
          {
            path: '/',
            element: (
              <Home>
                <ControlScreen />
              </Home>
            ),
          },
          screen('/agenda', 'agenda', <AgendaScreen />),
          screen('/imprevistos', 'incidents', <IncidentListScreen />),
          screen('/imprevistos/:id', 'incidents', <IncidentScreen />),
          pending('/participants', 'participants', ca.nav.participants, ca.pending.participants),
          pending('/participants/:id', 'participants', ca.titles.participant, ca.pending.participant),
          screen('/capacitat', 'capacity', <CapacityScreen />),
          pending('/el-meu-dia', 'my_day', ca.nav.my_day, ca.pending.my_day),
          screen('/estudis', 'studies', <StudiesScreen />),
          screen('/estudis/importar', 'studies', <ImportScreen />, 'study:import'),
          screen('/registre', 'audit', <AuditScreen />),
          // Mostra de components, només en desenvolupament. No forma part del producte.
          ...(import.meta.env.DEV
            ? [{ path: '/base', lazy: async () => ({ Component: (await import('./base-preview')).BasePreview }) }]
            : []),
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
]

export const createRouter = () => createBrowserRouter(routes)
