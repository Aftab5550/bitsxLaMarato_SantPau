import type { ReactNode } from 'react'
import { createBrowserRouter, type RouteObject } from 'react-router'
import { AgendaScreen } from '@/features/agenda/agenda-screen'
import { AuditScreen } from '@/features/audit/audit-screen'
import { CapacityScreen } from '@/features/capacity/capacity-screen'
import { DoctorsScreen } from '@/features/doctors/doctors-screen'
import { ChatScreen } from '@/features/chat/chat-screen'
import { ControlScreen } from '@/features/control/control-screen'
import { ChangesScreen } from '@/features/control/changes-screen'
import { IncidentListScreen } from '@/features/incidents/incident-list-screen'
import { IncidentScreen } from '@/features/incidents/incident-screen'
import { MapScreen } from '@/features/map/map-screen'
import { MyDayScreen } from '@/features/my-day/my-day-screen'
import { ParticipantListScreen } from '@/features/participants/participant-list-screen'
import { ParticipantScreen } from '@/features/participants/participant-screen'
import { ImportScreen } from '@/features/studies/import-screen'
import { StudiesScreen } from '@/features/studies/studies-screen'
import { portalRoutes } from '@/portal/routes'
import { Crash, Home, NotFound, RequireView } from './guards'
import { Layout } from './layout'
import { Login } from './login'
import type { Action, View } from './permissions'

const screen = (path: string, view: View, element: ReactNode, action?: Action): RouteObject => ({
  path,
  element: (
    <RequireView view={view} action={action}>
      {element}
    </RequireView>
  ),
})

export const routes: RouteObject[] = [
  {
    errorElement: <Crash />,
    // Només mentre es descarrega una ruta diferida en obrir la web.
    hydrateFallbackElement: <></>,
    children: [
      { path: '/entrar', element: <Login /> },
      portalRoutes,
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
          screen('/participants', 'participants', <ParticipantListScreen />),
          screen('/participants/:id', 'participants', <ParticipantScreen />),
          screen('/metges', 'doctors', <DoctorsScreen />),
          screen('/canvis', 'control', <ChangesScreen />),
          screen('/capacitat', 'capacity', <CapacityScreen />),
          screen('/el-meu-dia', 'my_day', <MyDayScreen />),
          screen('/estudis', 'studies', <StudiesScreen />),
          screen('/estudis/importar', 'studies', <ImportScreen />, 'study:import'),
          screen('/registre', 'audit', <AuditScreen />),
          screen('/chat', 'chat', <ChatScreen />),
          // Mapa de funcionalitats: obert a tots els rols, des del botó de la capçalera.
          { path: '/mapa', element: <MapScreen /> },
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
