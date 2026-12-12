import { EmptyState } from '@/components/data-states'
import { Screen, ScreenTitle } from '@/components/screen'
import { ca } from '@/i18n/ca'

/** Ocupa el lloc d'una pantalla fins que es construeix. Diu què hi haurà, sense inventar dades. */
export function PendingScreen({ title, detail }: { title: string; detail: string }) {
  return (
    <Screen name={title}>
      <ScreenTitle>{title}</ScreenTitle>
      <EmptyState title={ca.pending.title} detail={detail} />
    </Screen>
  )
}
