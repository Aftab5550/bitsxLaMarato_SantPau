import type { RouteObject } from 'react-router'

/** Cada pantalla es descarrega quan cal: la web professional no porta res del portal, ni al revés. */
export const portalRoutes: RouteObject = {
  path: '/pacient',
  lazy: async () => ({ ErrorBoundary: (await import('./layout')).PortalCrash }),
  children: [
    { path: 'entrar', lazy: async () => ({ Component: (await import('./login-screen')).LoginScreen }) },
    {
      lazy: async () => ({ Component: (await import('./layout')).PortalLayout }),
      children: [
        {
          lazy: async () => ({ Component: (await import('./layout')).AgendaGate }),
          children: [
            { index: true, lazy: async () => ({ Component: (await import('./home-screen')).HomeScreen }) },
            { path: 'visites', lazy: async () => ({ Component: (await import('./visits-screen')).VisitsScreen }) },
            { path: 'visites/:date/itinerari', lazy: async () => ({ Component: (await import('./itinerary-screen')).ItineraryScreen }) },
            { path: 'visites/:date', lazy: async () => ({ Component: (await import('./visit-screen')).VisitScreen }) },
            { path: 'cancellar', lazy: async () => ({ Component: (await import('./cancel-screen')).CancelScreen }) },
            { path: 'no-puc-venir/:date', lazy: async () => ({ Component: (await import('./request-screen')).RequestScreen }) },
          ],
        },
        { path: 'familia', lazy: async () => ({ Component: (await import('./family-screen')).FamilyScreen }) },
        { path: 'diari', lazy: async () => ({ Component: (await import('./chat-screen')).ChatScreen }) },
        { path: 'xat', lazy: async () => ({ Component: (await import('./chat-screen')).ChatScreen }) },
        { path: 'material', lazy: async () => ({ Component: (await import('./material-screen')).MaterialScreen }) },
        { path: 'dispositius', lazy: async () => ({ Component: (await import('./devices-screen')).DevicesScreen }) },
        { path: 'estudi', lazy: async () => ({ Component: (await import('./study-screen')).StudyScreen }) },
        { path: 'ajuda', lazy: async () => ({ Component: (await import('./help-screen')).HelpScreen }) },
        { path: '*', lazy: async () => ({ Component: (await import('./layout')).PortalNotFound }) },
      ],
    },
  ],
}
