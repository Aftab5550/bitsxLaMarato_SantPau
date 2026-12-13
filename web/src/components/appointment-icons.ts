import { Check, CircleCheck, Clock, TriangleAlert, type LucideIcon } from 'lucide-react'
import type { AppointmentTone } from './appointment-block'

/** Només les programades van sense icona: així cap estat no depèn del color. */
export const APPOINTMENT_ICONS: Partial<Record<AppointmentTone, LucideIcon>> = {
  confirmed: CircleCheck,
  conflict: TriangleAlert,
  request: Clock,
  done: Check,
}
