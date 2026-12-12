import { useSession } from '@/app/session'
import { Screen, ScreenTitle } from '@/components/screen'
import { ca } from '@/i18n/ca'
import { ResponsibleOverview } from './responsible-overview'
import { ControlGuide } from './control-guide'
import { CoordinationOverview } from './coordination-overview'
import { DirectionDashboard, DirectionHeaderActions } from './direction-dashboard'

/** Centre de control: (Direcció) tauler, (Coordinació) resum d'un cop d'ull i els passos del dia del perfil. */
export function ControlScreen() {
  const { user } = useSession()
  const direction = user.role === 'direccio'
  return (
    <Screen name={ca.nav.control}>
      <ScreenTitle
        detail={direction ? 'Visió global de la investigació clínica' : undefined}
        actions={direction ? <DirectionHeaderActions /> : undefined}
      >
        {direction ? 'Direcció' : ca.nav.control}
      </ScreenTitle>

      {direction && <DirectionDashboard />}
      {user.role === 'coordinacio' && <CoordinationOverview />}
      {user.role === 'responsable_seccio' && <ResponsibleOverview />}
      <ControlGuide />
    </Screen>
  )
}
