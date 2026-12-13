import {
  Calendar, FileText, MessageSquare, Gauge, History, LayoutDashboard, Stethoscope, TriangleAlert, Users, type LucideIcon,
} from 'lucide-react'
import type { User } from '@/api/contract'
import { can, type View } from './permissions'

export interface NavItem {
  view: View
  to: string
  icon: LucideIcon
}

const ITEMS: readonly NavItem[] = [
  { view: 'control', to: '/', icon: LayoutDashboard },
  { view: 'my_day', to: '/el-meu-dia', icon: LayoutDashboard },
  { view: 'agenda', to: '/agenda', icon: Calendar },
  { view: 'incidents', to: '/imprevistos', icon: TriangleAlert },
  { view: 'participants', to: '/participants', icon: Users },
  { view: 'doctors', to: '/metges', icon: Stethoscope },
  { view: 'capacity', to: '/capacitat', icon: Gauge },
  { view: 'studies', to: '/estudis', icon: FileText },
  { view: 'audit', to: '/registre', icon: History },
  { view: 'chat', to: '/chat', icon: MessageSquare },
]

export const navigationFor = (user: User): NavItem[] => ITEMS.filter((item) => can(user, `view:${item.view}`))

/** Pantalla d'entrada de cada rol: la primera del seu menú. */
export const homeFor = (user: User): string => navigationFor(user)[0]?.to ?? '/entrar'
