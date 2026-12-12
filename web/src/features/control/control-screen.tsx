import { Stethoscope, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import { useCan, useSession } from '@/app/session'
import { Screen, ScreenTitle } from '@/components/screen'
import { doctorsStore } from '@/features/doctors/doctors-screen'
import { ca } from '@/i18n/ca'
import { useStore } from '@/lib/demo-store'
import { ControlGuide } from './control-guide'
import { DirectionDashboard, DirectionHeaderActions } from './direction-dashboard'

/** Centre de control simplificat: avisos (imprevistos, baixes) i els passos del dia del perfil. */
export function ControlScreen() {
  const { open_incidents, user } = useSession()
  const direction = user.role === 'direccio'
  const can = useCan()
  const doctors = useStore(doctorsStore)
  const onLeave = doctors.filter((doctor) => doctor.leave !== null)

  return (
    <Screen name={ca.nav.control}>
      <ScreenTitle
        detail={direction ? 'Visió global de la investigació clínica' : undefined}
        actions={
          <>
            {direction && <DirectionHeaderActions />}
            {can('view:incidents') && (
              <Link
                to="/imprevistos"
                title={`${ca.control.incidents}: ${open_incidents}`}
                aria-label={`${ca.control.incidents}: ${open_incidents}`}
                className={
                  open_incidents > 0
                    ? 'flex items-center gap-1.5 rounded-control border border-critical bg-critical-bg px-3 py-1.5 font-semibold text-critical'
                    : 'flex items-center gap-1.5 rounded-control border border-line px-3 py-1.5 text-ink-soft'
                }
              >
                <TriangleAlert className="size-5" aria-hidden />
                <span className="text-item">{open_incidents}</span>
              </Link>
            )}
            {can('view:doctors') && onLeave.length > 0 && (
              <Link
                to="/metges"
                title={`De baixa: ${onLeave.map((doctor) => doctor.name).join(', ')}`}
                aria-label={`Gestió de metges: ${onLeave.length} de baixa`}
                className="flex items-center gap-1.5 rounded-control border border-warning bg-warning-bg px-3 py-1.5 font-semibold text-warning"
              >
                <Stethoscope className="size-5" aria-hidden />
                <span className="text-item">{onLeave.length}</span>
              </Link>
            )}
          </>
        }
      >
        {direction ? 'Direcció' : ca.nav.control}
      </ScreenTitle>

      {direction && <DirectionDashboard />}
      <ControlGuide />
    </Screen>
  )
}
